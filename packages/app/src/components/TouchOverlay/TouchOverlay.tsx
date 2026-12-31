// TSK-060 — TouchOverlay: D-pad + pulsanti virtuali per mobile (US-026).
// TSK-061 — Config posizione/dimensione/opacità persistita (US-027).
// TSK-064 — Layout responsivo: classi landscape + safe-area CSS (US-030).
// TSK-066 — Feedback aptico opzionale via Capacitor Haptics (US-032).
//
// Visibile solo su touch device (`window.matchMedia('(pointer: coarse)')`).
// `aria-hidden="true"`: elemento puramente touch, non nel tab order.
// Aspetto: ruoli SoliDS. Posizione e misura dei tasti: styles/app.css.
// Persistenza config via ConfigPort (store `config`, chiave `touch-overlay`).

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from "lucide-react";
import { useHaptics } from "./useHaptics";
import type { Core } from "../../domain/types";
import type { InputMapping } from "../../domain/input-mapping";
import type { GameButton } from "../../core/core-wrapper";
import type { ConfigPort } from "../../storage/port";
import { BUTTON_MAP, DPAD_DIRECTIONS } from "./button-map";
import {
  useTouchOverlayConfig,
  type TouchOverlayConfig,
} from "./useTouchOverlayConfig";

const KEY_BASE =
  "flex cursor-pointer select-none touch-none items-center justify-center border border-outline-variant shadow-sm active:brightness-125";

const DPAD_KEY = cn(KEY_BASE, "bg-surface-container-highest text-on-surface [&_svg]:size-6");

/** Raccordo del D-pad: arrotondati solo gli angoli esterni di ogni braccio. */
const DPAD_SHAPE: Record<string, string> = {
  up: "rounded-t-corner-md border-b-0",
  left: "rounded-l-corner-md border-r-0",
  right: "rounded-r-corner-md border-l-0",
  down: "rounded-b-corner-md border-t-0",
};

const DPAD_ICON: Record<string, LucideIcon> = {
  up: ChevronUp,
  left: ChevronLeft,
  right: ChevronRight,
  down: ChevronDown,
};

/** Aspetto dei pulsanti azione: A primario, B terziario, gli altri neutri. */
function actionKeyClass(button: GameButton): string {
  if (button === "a")
    return cn(KEY_BASE, "sd-type-title-large rounded-full border-transparent bg-primary text-primary-foreground");
  if (button === "b")
    return cn(KEY_BASE, "sd-type-title-large rounded-full border-transparent bg-tertiary text-tertiary-foreground");
  return cn(
    KEY_BASE,
    "sd-type-label-large h-11 min-w-0 flex-1 rounded-corner-full bg-surface-container-highest text-on-surface",
  );
}

export interface TouchOverlayProps {
  /** Core della sessione corrente: determina il set di pulsanti. */
  core: Core;
  /** InputMapping a cui instradare gli eventi touch. */
  inputMapping: InputMapping;
  /**
   * Porta di persistenza opzionale (ConfigPort). Se assente, la config
   * vive solo nello stato locale (no crash — backward compat).
   */
  storage?: ConfigPort;
  /**
   * TSK-066 — Feedback aptico abilitato (default: false).
   * Valore derivato da `useHapticsConfig(storage)` a livello App; passato come
   * prop per rendere il componente testabile senza Capacitor.
   */
  hapticsEnabled?: boolean;
  /**
   * TSK-062 — Nasconde l'overlay quando un gamepad Bluetooth è connesso
   * (default: true). Impostare a `false` per mostrare sempre l'overlay
   * anche con gamepad attivo (toggle "Nascondi overlay con gamepad" in Settings).
   */
  hideWhenGamepad?: boolean;
  /**
   * TSK-062 — true se ≥1 gamepad è attualmente connesso.
   * Propagato da `useGamepadDetection` a livello Player/App.
   */
  gamepadConnected?: boolean;
  /**
   * Variante B — true quando il Player è in modalità schermo intero.
   * In fullscreen l'overlay usa `position:absolute; inset:0` ancorato a
   * `.sb-screen` (comportamento INCREMENT 3 invariato).
   * In non-fullscreen portrait l'overlay è reso nel flusso normale (sotto
   * lo schermo); in landscape usa il layout a 3 colonne via CSS.
   * Default: false (portrait non-fullscreen).
   */
  isFullscreen?: boolean;
}

/** Determina se il dispositivo è touch-primary. */
export function isTouchDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * TSK-064 — Hook che osserva il media query `(orientation: landscape)`.
 * Ritorna `true` quando il dispositivo è in landscape.
 * Usa `matchMedia` + listener per aggiornare lo stato alla rotazione.
 */
function useLandscape(): boolean {
  const [landscape, setLandscape] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(orientation: landscape)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(orientation: landscape)");
    const handler = (e: MediaQueryListEvent) => setLandscape(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  return landscape;
}

/** Stile CSS inline derivato dalla `TouchOverlayConfig` (CSS custom properties). */
function configToCssVars(cfg: TouchOverlayConfig): React.CSSProperties {
  return {
    // Casting necessario per proprietà custom non riconosciute da CSSProperties.
    ["--sb-touch-opacity" as string]: String(cfg.opacity),
    ["--sb-touch-scale" as string]: String(cfg.scale),
    ["--sb-touch-dx" as string]: `${cfg.dpadOffsetX}%`,
    ["--sb-touch-dy" as string]: `${cfg.dpadOffsetY}%`,
    ["--sb-touch-bx" as string]: `${cfg.buttonsOffsetX}%`,
    ["--sb-touch-by" as string]: `${cfg.buttonsOffsetY}%`,
  } as React.CSSProperties;
}

/**
 * Handler touch riutilizzabile che chiama `inputMapping.sendTouchInput`.
 * TSK-066: il parametro `onTouchStart` opzionale viene invocato prima di
 * `sendTouchInput` (es. triggerImpact per haptics).
 */
function useTouchHandlers(
  inputMapping: InputMapping,
  onTouchStartExtra?: () => void,
) {
  const handleTouchStart = useCallback(
    (button: GameButton) => (e: React.TouchEvent) => {
      e.preventDefault();
      onTouchStartExtra?.();
      inputMapping.sendTouchInput(button, true);
    },
    [inputMapping, onTouchStartExtra],
  );
  const handleTouchEnd = useCallback(
    (button: GameButton) => (e: React.TouchEvent) => {
      e.preventDefault();
      inputMapping.sendTouchInput(button, false);
    },
    [inputMapping],
  );
  // onTouchCancel: l'OS può cancellare il touch in corso (es. long-press che
  // apre il menu nativo, gesture di sistema, chiamata in arrivo). In quel caso
  // `touchend` NON arriva e il pulsante resterebbe "premuto" → il personaggio
  // continua a camminare nella direzione del tasto tenuto. Rilasciamo qui con
  // la stessa logica del touchend (rilascio del pulsante).
  return { handleTouchStart, handleTouchEnd, handleTouchCancel: handleTouchEnd };
}

/** Blocca il menu contestuale nativo (copia/condividi) sul long-press. */
function preventContextMenu(e: React.MouseEvent) {
  e.preventDefault();
}

export function TouchOverlay({
  core,
  inputMapping,
  storage,
  hapticsEnabled = false,
  hideWhenGamepad = true,
  gamepadConnected = false,
  isFullscreen = false,
}: TouchOverlayProps) {
  // Solo su touch device.
  if (!isTouchDevice()) return null;
  // TSK-062 — auto-hide: se un gamepad è connesso e `hideWhenGamepad` è true,
  // l'overlay non viene reso (CSS `display: none` equivalente — no DOM overhead).
  if (hideWhenGamepad && gamepadConnected) return null;

  return (
    <TouchOverlayInner
      core={core}
      inputMapping={inputMapping}
      storage={storage}
      hapticsEnabled={hapticsEnabled}
      isFullscreen={isFullscreen}
    />
  );
}

/**
 * Componente interno separato per permettere agli hook di girare
 * SEMPRE (no conditional hook call sopra il guard `isTouchDevice`).
 * Il guard rimane nel `TouchOverlay` wrapper, che è il componente
 * pubblico. Gli hook possono essere chiamati condizionalmente QUI
 * perché questo componente è reso solo su touch device.
 *
 * Due disposizioni: ai lati dello schermo (orizzontale, schermo intero) oppure in
 * fila sotto i comandi (verticale). Le regole stanno in styles/app.css.
 */
function TouchOverlayInner({
  core,
  inputMapping,
  storage,
  hapticsEnabled = false,
  isFullscreen = false,
}: TouchOverlayProps) {
  const { config, setConfig, save } = useTouchOverlayConfig(storage);
  const [showConfig, setShowConfig] = useState(false);
  // TSK-066 — feedback aptico opzionale.
  const { triggerImpact } = useHaptics(hapticsEnabled);
  const { handleTouchStart, handleTouchEnd, handleTouchCancel } = useTouchHandlers(inputMapping, triggerImpact);
  // TSK-064 — orientamento landscape.
  const landscape = useLandscape();
  const buttons = BUTTON_MAP[core] ?? BUTTON_MAP["gambatte"];

  // Schermo intero e orizzontale: tasti ai due lati dello schermo di gioco.
  // Verticale: tasti in fila nel flusso della pagina, sotto i comandi.
  const beside = isFullscreen || landscape;

  const key = (button: GameButton) => ({
    type: "button" as const,
    "aria-hidden": true,
    tabIndex: -1,
    onTouchStart: handleTouchStart(button),
    onTouchEnd: handleTouchEnd(button),
    onTouchCancel: handleTouchCancel(button),
    onContextMenu: preventContextMenu,
  });

  const actionKey = (button: GameButton) => {
    const spec = buttons.find((b) => b.button === button);
    if (!spec) return null;
    return (
      <button
        key={button}
        {...key(button)}
        className={cn("ab", `ab-${button}`, actionKeyClass(button))}
        data-testid={`sb-touch-btn-${button}`}
      >
        {spec.label}
      </button>
    );
  };

  return (
    <div
      className={cn(
        "sb-touch-overlay",
        landscape && "sb-touch-landscape",
        beside ? "sb-touch-side" : "sb-touch-portrait-flow order-last",
      )}
      aria-hidden={showConfig ? undefined : true}
      data-testid="sb-touch-overlay"
      data-landscape={landscape ? "true" : "false"}
      data-fullscreen={isFullscreen ? "true" : "false"}
      style={configToCssVars(config)}
    >
      {/* Sinistra: L e SEL sopra il D-pad. */}
      <div className="sb-touch-cluster sb-touch-left">
        <div className="flex gap-2">
          {actionKey("l")}
          {actionKey("select")}
        </div>
        <div className="sb-dpad" data-testid="sb-touch-dpad">
          {DPAD_DIRECTIONS.map(({ button }) => {
            const Icon = DPAD_ICON[button]!;
            return (
              <button
                key={button}
                {...key(button)}
                className={cn("dp", `dp-${button}`, DPAD_KEY, DPAD_SHAPE[button])}
                data-testid={`sb-touch-dpad-${button}`}
              >
                <Icon aria-hidden="true" />
              </button>
            );
          })}
          <div className="dp-center bg-surface-container-highest" aria-hidden="true" />
        </div>
      </div>

      <button
        type="button"
        className={cn(
          "state-layer pointer-events-auto flex size-12 shrink-0 items-center justify-center rounded-corner-full text-on-surface-variant [&_svg]:size-5",
          beside && "absolute right-0 top-0 z-10 bg-surface-container-high short:-top-1 short:size-11",
        )}
        data-testid="sb-touch-config-toggle"
        onClick={() => setShowConfig((v) => !v)}
        aria-hidden="true"
        tabIndex={-1}
        title={showConfig ? "Chiudi" : "Configura overlay"}
      >
        {showConfig ? <X aria-hidden="true" /> : <SlidersHorizontal aria-hidden="true" />}
      </button>

      {/* Destra: STA e R sopra A e B, in diagonale come sulla console. */}
      <div className="sb-touch-cluster sb-touch-right" data-testid="sb-touch-buttons">
        <div className="flex gap-2">
          {actionKey("start")}
          {actionKey("r")}
        </div>
        <div className="sb-ab">
          {actionKey("b")}
          {actionKey("a")}
        </div>
      </div>

      {showConfig && (
        <TouchOverlayConfigPanel
          config={config}
          onChange={setConfig}
          onSave={save}
          onClose={() => setShowConfig(false)}
        />
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// Config panel (TSK-061 + TSK-114)
// TSK-114 (US-059, EP-016):
//   1. Rimosso aria-hidden="true" dal wrapper — il pannello deve essere
//      accessibile a screen reader e navigazione tastiera.
//   2. Aggiunto aria-labelledby sull'heading interno (h3, già nel DOM).
//   3. Focus iniziale sull'heading al mount: screen reader annuncia il contesto.
//   4. I range input hanno già aria-label (verificato: "Opacità overlay" etc.).
// --------------------------------------------------------------------------

interface TouchOverlayConfigPanelProps {
  config: TouchOverlayConfig;
  onChange: (next: Partial<TouchOverlayConfig>) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
}

function TouchOverlayConfigPanel({
  config,
  onChange,
  onSave,
  onClose,
}: TouchOverlayConfigPanelProps) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // TSK-114 — heading ref per il focus iniziale (annuncia contesto al mount).
  const headingRef = useRef<HTMLHeadingElement>(null);

  // TSK-114 — focus iniziale sull'heading quando il pannello viene montato.
  // Consente a screen reader (VoiceOver/NVDA) di annunciare il contesto del
  // pannello senza che l'utente debba esplorare manualmente.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave();
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  // TSK-114 — id stabile per aria-labelledby del wrapper.
  const panelHeadingId = "sb-touch-config-heading";

  return (
    <div
      ref={panelRef}
      className="pointer-events-auto fixed inset-x-4 top-[calc(1rem+env(safe-area-inset-top,0px))] z-40 mx-auto flex max-h-[calc(100dvh-2rem)] max-w-sm flex-col gap-3 overflow-y-auto rounded-corner-xl bg-surface-container-high p-6 text-on-surface shadow-lg [--slider-gap:var(--surface-container-high)]"
      data-testid="sb-touch-config-panel"
      role="region"
      aria-labelledby={panelHeadingId}
    >
      <h3
        id={panelHeadingId}
        ref={headingRef}
        className="sd-type-title-large m-0 outline-none"
        tabIndex={-1}
      >
        Configurazione overlay touch
      </h3>

      <div className="flex flex-col gap-2 short:grid short:grid-cols-2 short:gap-x-6">
        <div className="space-y-1">
          <Label>
            Opacità: {Math.round(config.opacity * 100)}%
          </Label>
          <Slider
            min={0.2}
            max={1}
            step={0.05}
            value={[config.opacity]}
            data-testid="sb-touch-config-opacity"
            aria-label="Opacità overlay"
            onValueChange={([v]) => onChange({ opacity: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>
            Dimensione: {Math.round(config.scale * 100)}%
          </Label>
          <Slider
            min={0.5}
            max={1.5}
            step={0.05}
            value={[config.scale]}
            data-testid="sb-touch-config-scale"
            aria-label="Dimensione overlay"
            onValueChange={([v]) => onChange({ scale: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>D-pad sinistra: {config.dpadOffsetX}%</Label>
          <Slider
            min={0}
            max={40}
            step={1}
            value={[config.dpadOffsetX]}
            data-testid="sb-touch-config-dpad-x"
            aria-label="Posizione D-pad orizzontale"
            onValueChange={([v]) => onChange({ dpadOffsetX: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>D-pad basso: {config.dpadOffsetY}%</Label>
          <Slider
            min={0}
            max={40}
            step={1}
            value={[config.dpadOffsetY]}
            data-testid="sb-touch-config-dpad-y"
            aria-label="Posizione D-pad verticale"
            onValueChange={([v]) => onChange({ dpadOffsetY: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>Pulsanti destra: {config.buttonsOffsetX}%</Label>
          <Slider
            min={0}
            max={40}
            step={1}
            value={[config.buttonsOffsetX]}
            data-testid="sb-touch-config-btns-x"
            aria-label="Posizione pulsanti orizzontale"
            onValueChange={([v]) => onChange({ buttonsOffsetX: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>Pulsanti basso: {config.buttonsOffsetY}%</Label>
          <Slider
            min={0}
            max={40}
            step={1}
            value={[config.buttonsOffsetY]}
            data-testid="sb-touch-config-btns-y"
            aria-label="Posizione pulsanti verticale"
            onValueChange={([v]) => onChange({ buttonsOffsetY: v })}
          />
        </div>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          className="flex-1"
          onClick={handleSave}
          disabled={saving}
          data-testid="sb-touch-config-save"
        >
          {saving ? "Salvataggio…" : "Salva"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          data-testid="sb-touch-config-close"
        >
          Chiudi
        </Button>
      </div>

      {saved && (
        <p className="sd-type-body-medium m-0 text-on-surface-variant" role="status" data-testid="sb-touch-config-saved">
          Config salvata.
        </p>
      )}
    </div>
  );
}
