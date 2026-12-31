// TSK-008 — Player: viewport + mount del core (US-010).
// TSK-014 — controlli pausa/ripresa/arresto (US-011).
// TSK-035 — Schermo intero (US-020): Fullscreen API sul contenitore `.sb-screen`,
//           engine-agnostico (vedi design_&_architecture/architecture-overview.md §EP-005).
// TSK-036 — Scala + aspect ratio (US-021): CSS sul contenitore `.sb-screen` e
//           regola scoped per il `<canvas>` interno (object-fit). Persistenza
//           via `VideoSettingsPort` (opzionale). Engine-agnostico.
// TSK-037 — Filtri base (US-022): nearest/smoothing/scanline. `image-rendering`
//           sul canvas (regola scoped accanto a object-fit) + overlay scanline
//           via CSS dentro `.sb-screen` (sopra il canvas, pointer-events:none).
//           Engine-agnostico anche qui: nessuna modifica a `EmulatorEngine`.
// TSK-041 — Bugfix runtime US-016 AC3: canvas perso dopo WasmBoy.loadState.
//           Causa: `.sb-screen` veniva passato all'engine come container ma
//           contiene anche figli React (placeholder testuale + overlay scanline).
//           Il canvas appeso imperativamente da WasmBoyEngine.ensureCanvas è un
//           nodo "non-React" tra fratelli React: su re-render React riconcilia
//           i figli di `.sb-screen` e può rimuovere/clobberare quel canvas.
//           Fix engine-agnostico: introdurre un host React-VUOTO dedicato
//           (`<div ref={canvasHostRef} className="sb-canvas-host" />`) DENTRO
//           `.sb-screen`. Il canvas vive solo lì; React non riconcilia mai i
//           figli dell'host (nessun figlio React dichiarato). Placeholder
//           testuale e overlay scanline restano fratelli dell'host dentro
//           `.sb-screen`, così CSS scoping e fullscreen restano invariati.
// Monta il viewport di gioco e avvia l'esecuzione tramite CoreWrapper (ADR-003).
// L'EmulatorEngine (EmulatorJS in runtime) è iniettato → componente testabile.

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Gamepad2, Maximize, Minimize, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
// TSK-062 — Gamepad detection: auto-hide TouchOverlay quando un controller BT è connesso.
import { useGamepadDetection } from "../../domain/useGamepadDetection";
// TSK-065 — App lifecycle: pausa/ripresa emulazione in background via Capacitor + visibility API.
import { useAppLifecycle } from "../../domain/useAppLifecycle";
import {
  CoreWrapper,
  type EmulatorEngine,
  type LoadOptions,
  type SessionState,
} from "../../core/core-wrapper";
import type { Core } from "../../domain/types";
import { useFullscreen } from "./useFullscreen";
import { SaveStatePanel, type SaveServicePort } from "./SaveStatePanel";
import type {
  AutosaveSramResult,
  RestoreSramResult,
} from "../../domain/save-service";
import {
  aspectToCanvasObjectFit,
  filterShowsScanlineOverlay,
  filterToCanvasImageRendering,
  useVideoSettings,
  videoSettingsToContainerStyle,
  type VideoSettings,
  type VideoSettingsPort,
} from "./useVideoSettings";
// TSK-060 / TSK-061 — TouchOverlay: D-pad + pulsanti virtuali + config persistita (US-026/US-027).
import type { InputMapping } from "../../domain/input-mapping";
import type { ConfigPort } from "../../storage/port";
import { TouchOverlay, isTouchDevice } from "../TouchOverlay/TouchOverlay";
import { cn } from "@/lib/utils";

/**
 * Operazioni SRAM (salvataggio in-game/batteria, US-017) consumate dal Player
 * per ripristinare il salvataggio all'avvio e persisterlo quando si lascia il
 * gioco. Segregato dal `SaveServicePort` (save state, US-016): il `SaveService`
 * di dominio le implementa entrambe, ma i due gruppi hanno cicli di vita diversi
 * (SRAM = lifecycle del gioco; save state = azione esplicita dell'utente).
 */
export interface SramPort {
  restoreSram(engine: EmulatorEngine, romId: string): Promise<RestoreSramResult>;
  autosaveSram(engine: EmulatorEngine, romId: string): Promise<AutosaveSramResult>;
}

// TSK-103 — etichette HUD localizzate (UX-018): centralizzate qui per
// evitare drift fra componente, test e visual/functional oracle. Lo stato
// `loaded` (transitorio post-load, pre-start) eredita la label di idle:
// l'utente lo percepisce come "non ancora avviato".
const HUD_STATE_LABELS: Record<"idle" | "loaded" | "running" | "paused", string> = {
  idle: "Premi Avvia",
  loaded: "Premi Avvia",
  running: "In esecuzione",
  paused: "In pausa",
};
const HUD_TITLE_IDLE = "Nessun gioco selezionato";

/** Stato mostrato finché non c'è una ROM: "Premi Avvia" sarebbe un invito a vuoto. */
const HUD_NO_GAME = "Carica una ROM";

/** Larghezza fissa: "Avvia", "Pausa" e "Riprendi" occupano lo stesso spazio. */
const PRIMARY_CONTROL = "h-12 w-full min-w-32";

export interface PlayerProps {
  /** Engine di emulazione (EmulatorJS in runtime). */
  engine: EmulatorEngine;
  /** ROM e core risolti a monte (riconoscimento piattaforma). */
  rom: LoadOptions;
  /** Titolo mostrato nell'HUD. */
  title?: string;
  /**
   * Contenuto accanto allo schermo (sotto, su finestre strette) quando non c'è il
   * pannello dei save state: l'invito a caricare una ROM.
   */
  aside?: ReactNode;
  /**
   * TSK-036 — preferenze video (scala + aspect). Se passate, il componente è
   * "controllato" dall'esterno (utile quando la composizione applicativa
   * condivide lo stato con Settings). Altrimenti il Player gestisce uno stato
   * interno opzionalmente persistito via `videoConfigPort`.
   */
  videoSettings?: VideoSettings;
  /** Porta di persistenza opzionale per le preferenze video (US-021). */
  videoConfigPort?: VideoSettingsPort;
  /**
   * TSK-032 — servizio di dominio per i save state (US-016, ADR-006).
   * Se assente, il pannello "Save state" non viene reso (composizione legacy
   * o test focalizzati su altri aspetti del Player non lo richiedono).
   */
  saveService?: SaveServicePort & Partial<SramPort>;
  /**
   * TSK-032 — ID della ROM in sessione, usato dal pannello save state per
   * filtrare ed etichettare le entry (US-018 AC2: solo i saves del gioco
   * corrente). Senza romId il pannello si auto-disabilita.
   */
  romId?: string;
  /**
   * TSK-032 — core canonico della ROM corrente. Il pannello lo passa al
   * SaveService.loadState per il guard cross-engine (ADR-006 §Conseguenze).
   */
  currentCore?: Core;
  /**
   * TSK-060 — InputMapping da passare al TouchOverlay per instradare gli eventi
   * touch verso il core. Se assente, il TouchOverlay non viene montato (backward
   * compat — test legacy invariati).
   */
  inputMapping?: InputMapping;
  /**
   * TSK-061 — Porta di persistenza per la config TouchOverlay (US-027).
   * Se assente, la config TouchOverlay usa solo lo stato locale (no crash).
   */
  touchConfigStorage?: ConfigPort;
  /**
   * TSK-066 — Feedback aptico abilitato (US-032).
   * Propagato al TouchOverlay; default false (no vibrazione).
   */
  hapticsEnabled?: boolean;
  /**
   * TSK-062 — Nasconde il TouchOverlay quando un gamepad BT è connesso (default: true).
   * Corrisponde al toggle "Nascondi overlay con gamepad" in Settings (US-028).
   */
  hideOverlayWhenGamepad?: boolean;
  /**
   * TSK-100 (US-053) — Avvio automatico ROM dalla Library (UX-CF1-01 "tap = start").
   *
   * Quando `true` e il Player è in stato `idle` con una ROM "reale" (fileBlob
   * non vuoto), il Player invoca `handlePlay()` automaticamente al mount /
   * all'aggiornamento della ROM, senza richiedere il click manuale su "Avvia".
   *
   * Backward compat: default `false`/`undefined` → comportamento legacy
   * (l'utente preme manualmente "Avvia"). Il trigger è guardato da un ref
   * interno (`autoStartedForRomRef`) che memorizza l'identità del Blob ROM già
   * autoavviato: una nuova ROM riattiva il trigger; ri-render con la stessa ROM
   * è no-op (no loop, no doppi `wrapper.load`).
   *
   * NB: blob "vuoti" (placeholder `new Blob()` di App.tsx in stato idle, vedi
   * App.tsx#385-393) sono ignorati — l'auto-avvio richiede una ROM materiale.
   *
   * TSK-102 (futuro) — il toggle Settings "Avvio automatico dalla libreria"
   * controllerà a livello App.tsx il valore qui passato (oggi App.tsx ne usa
   * un default ON quando la selezione viene dalla Library, vedi
   * `handleLibrarySelect`).
   */
  autoStart?: boolean;
  /**
   * TSK-101 (US-053) — Callback osservazionale sullo stato di sessione del
   * Player ("idle" | "loaded" | "running" | "paused").
   *
   * App.tsx la usa per tracciare a livello composizione lo stato del Player
   * senza duplicare la sorgente di verità: lo stato canonico resta nel
   * `CoreWrapper` (R.M1 single-source-of-truth). Necessaria per il gate di
   * conferma cambio gioco (UX-CF1-02): tap su una ROM diversa mentre il
   * Player è `running` o `paused` apre un dialog modale ("Cambia gioco?")
   * prima di sostituire `selected`. Senza esposizione di `state` ad App.tsx
   * il gate sarebbe scollegato dalla realtà del gioco.
   *
   * Contratto:
   * - Invocata al mount con lo stato iniziale ("idle").
   * - Invocata a ogni transizione di `state` (idle/loaded/running/paused),
   *   dopo che il `setState` ha causato il re-render.
   * - Semantica fire-and-forget: il Player non si aspetta alcun ritorno.
   *
   * Backward compat: default `undefined` → no-op (nessuna call), tutti i test
   * legacy continuano a passare invariati.
   */
  onStateChange?: (state: SessionState) => void;
}

export function Player({
  engine,
  rom,
  title,
  aside,
  videoSettings,
  videoConfigPort,
  saveService,
  romId,
  currentCore,
  inputMapping,
  touchConfigStorage,
  hapticsEnabled = false,
  hideOverlayWhenGamepad = true,
  autoStart = false,
  onStateChange,
}: PlayerProps) {
  const wrapper = useMemo(() => new CoreWrapper(engine), [engine]);
  const [state, setState] = useState(wrapper.currentState);

  // TSK-062 — Gamepad API: rilevamento connessione controller BT.
  // L'inputMapping viene passato così il polling dei pulsanti invia input al core.
  const { connected: gamepadConnected } = useGamepadDetection(inputMapping);

  // TSK-065 — App lifecycle: pausa/ripresa emulazione quando l'app va in background.
  // Passiamo `wrapper` come target (ha pause/resume/currentState).
  // Re-sincroniamo `state` locale dopo le chiamate interne al wrapper, ma
  // useAppLifecycle chiama direttamente wrapper.pause/resume: il `state` React
  // si desincronizza. Per mantenere coerenza, passiamo un proxy che aggiorna
  // `setState` insieme ai metodi del wrapper.
  const lifecycleTarget = useMemo(() => ({
    pause() {
      wrapper.pause();
      setState(wrapper.currentState);
    },
    resume() {
      wrapper.resume();
      setState(wrapper.currentState);
    },
    get currentState() {
      return wrapper.currentState;
    },
  }), [wrapper]);

  useAppLifecycle(lifecycleTarget);
  const [error, setError] = useState<string | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  // TSK-041 — host React-vuoto per il canvas imperativo dell'engine. Sta
  // DENTRO `.sb-screen` (così il CSS scoped `.sb-screen ... canvas` continua
  // a matchare il canvas appeso dall'engine) ma non ha figli React, quindi
  // React non riconcilia mai il suo contenuto. Questo isola il canvas
  // imperativo dal flusso di re-render (vedi commento di intestazione).
  const canvasHostRef = useRef<HTMLDivElement>(null);

  // TSK-035 — fullscreen sul contenitore del viewport (engine-agnostico).
  const fullscreen = useFullscreen(screenRef);

  // TSK-036 — preferenze video. Se il componente è controllato dall'esterno
  // (prop `videoSettings`), saltiamo lo stato interno; altrimenti carichiamo
  // dalla porta (opzionale) e gestiamo qui lo stato.
  // F-036-06: `internal.value` è SEMPRE definito (l'hook ritorna i default in
  // attesa del load), quindi un secondo `?? DEFAULT_VIDEO_SETTINGS` sarebbe
  // dead code.
  const internal = useVideoSettings(videoConfigPort);
  const effectiveSettings: VideoSettings = videoSettings ?? internal.value;

  // Stile inline sul contenitore: width (in funzione del fattore) + aspect-ratio.
  const screenStyle = videoSettingsToContainerStyle(effectiveSettings);
  // `object-fit` per il canvas interno reso dall'adapter. Veicolato via un
  // selettore scoped sull'id univoco del contenitore (evita di toccare il CSS
  // globale e resta engine-agnostico).
  const screenId = useId();
  const canvasObjectFit = aspectToCanvasObjectFit(effectiveSettings.aspect);
  // TSK-037 — filtro: `image-rendering` sul canvas + overlay scanline (US-022).
  const canvasImageRendering = filterToCanvasImageRendering(
    effectiveSettings.filter,
  );
  const showScanlineOverlay = filterShowsScanlineOverlay(
    effectiveSettings.filter,
  );

  // US-017 — persiste la SRAM (salvataggio in-game/batteria) della ROM corrente.
  // Best-effort: un fallimento non deve impedire pausa/stop/uscita. No-op se la
  // composizione non fornisce il SaveService o non c'è una ROM in sessione.
  async function persistSram() {
    if (!saveService?.autosaveSram || !romId) return;
    try {
      await saveService.autosaveSram(engine, romId);
    } catch {
      // Salvataggio best-effort: l'engine può non esporre la SRAM (capability)
      // o non avere battery RAM. Non propaghiamo nell'area errori del Player.
    }
  }

  // Un avvio alla volta: toccare "Avvia" mentre l'avvio automatico sta ancora
  // caricando la ROM la caricherebbe due volte, e il motore va in errore.
  const launchingRef = useRef(false);
  async function handlePlay() {
    if (launchingRef.current) return;
    launchingRef.current = true;
    setError(null);
    try {
      // TSK-022 / TSK-041: passa al motore l'HOST DEDICATO (React-vuoto) e non
      // `.sb-screen`, così il canvas imperativo non ha mai fratelli React che
      // possano causarne la rimozione su re-render (anti-pattern React↔DOM
      // imperativo che bloccava US-016 AC3 dopo `WasmBoy.loadState`). Fallback
      // su screenRef solo se l'host non è ancora montato (test legacy): il
      // canvas resterebbe comunque dentro `.sb-screen`, ma senza l'isolamento.
      const container =
        canvasHostRef.current ?? screenRef.current ?? undefined;
      if (wrapper.currentState === "idle") {
        await wrapper.load({ ...rom, container });
        // US-017 — ripristina la SRAM persistita PRIMA di avviare il loop, così
        // il gioco parte con il salvataggio in-game della sessione precedente
        // (senza questo wiring la SRAM veniva persa: restoreSram non era mai
        // invocato da nessun consumatore). No-op se non c'è SaveService/ROM o
        // se non esiste SRAM salvata.
        // TSK-092 — SRAM = persistenza best-effort (vedi wiki
        // `save-state-e-sram.md`): un reject di `restoreSram` (SRAM assente,
        // IDB transitorio, engine senza capability) NON deve interrompere
        // l'avvio del gioco né mostrare "ROM non trovata" all'utente — quel
        // messaggio appartiene esclusivamente al fallimento di `wrapper.load()`.
        // Try/catch separato e log non-error (`console.warn`) per coerenza con
        // `persistSram` (best-effort, vedi sopra).
        if (saveService?.restoreSram && romId) {
          try {
            await saveService.restoreSram(engine, romId);
          } catch (sramErr) {
            console.warn(
              "[Player] restoreSram best-effort failed; continuing without SRAM restore",
              sramErr,
            );
          }
        }
      }
      wrapper.start();
      setState(wrapper.currentState);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      launchingRef.current = false;
    }
  }

  // TSK-014 — controlli di esecuzione (US-011).
  function handlePause() {
    // Persisti la SRAM (fire-and-forget): WasmBoy mantiene la memoria della
    // cartuccia anche dopo pause/stop, quindi non serve bloccare il comando di
    // pausa. Tenere il handler sincrono preserva il contratto UI (pausa immediata).
    void persistSram();
    wrapper.pause();
    setState(wrapper.currentState);
  }
  function handleResume() {
    wrapper.resume();
    setState(wrapper.currentState);
  }
  function handleStop() {
    void persistSram();
    wrapper.stop();
    setState(wrapper.currentState);
  }

  // TSK-035 — toggle schermo intero. Eventuali reject (es. gesto utente mancante,
  // contesto non permesso) sono riportati nell'area `error` come gli altri errori
  // del Player, senza far cadere il componente.
  async function handleFullscreenToggle() {
    setError(null);
    try {
      await fullscreen.toggle();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  // TSK-100 (US-053) — Auto-start ROM dalla Library (UX-CF1-01 "tap = start").
  // Trigger una sola volta per identità del Blob ROM: il ref memorizza l'ultimo
  // blob autoavviato così su re-render con la stessa ROM non rilanciamo
  // `handlePlay`. Il ref si resetta implicitamente quando il blob cambia (nuova
  // ROM in sessione). `handlePlayRef` è aggiornato ad ogni render perché
  // `handlePlay` chiude su `wrapper`/`saveService`/`romId`/`rom`/`engine`: senza
  // ref-stable la deps array sarebbe enorme e fragile (esaustivo solo a costo
  // di riavviare l'effect su ogni input). Pattern già utilizzato da React docs
  // per "trigger su evento" — vedi useEffectEvent (pattern equivalente).
  const handlePlayRef = useRef(handlePlay);
  useEffect(() => {
    handlePlayRef.current = handlePlay;
  });
  const autoStartedForRomRef = useRef<Blob | null>(null);
  useEffect(() => {
    if (!autoStart) return;
    if (state !== "idle") return;
    // F-100-01: ignora blob "placeholder" vuoti (App.tsx in stato idle senza
    // ROM selezionata monta `new Blob()` per tenere il Player sempre montato).
    // L'auto-avvio richiede una ROM materiale.
    if (rom.rom.size === 0) return;
    // F-100-02: stessa identità Blob già autoavviata → no-op (no loop su
    // re-render). React garantisce stable identity per la stessa `rom` prop
    // finché App.tsx non costruisce un nuovo oggetto LoadOptions.
    if (autoStartedForRomRef.current === rom.rom) return;
    autoStartedForRomRef.current = rom.rom;
    void handlePlayRef.current();
  }, [autoStart, state, rom.rom]);

  // US-017 — autosave SRAM quando l'app passa in background o la pagina viene
  // scaricata. Su mobile l'utente raramente preme "Arresta": tipicamente manda
  // l'app in background (visibilitychange → hidden) o chiude la scheda
  // (pagehide). Senza questo il salvataggio in-game andrebbe perso. Best-effort,
  // attivo solo quando c'è un gioco in esecuzione con SaveService + ROM.
  useEffect(() => {
    if (!saveService?.autosaveSram || !romId) return;
    if (typeof document === "undefined") return;
    const flush = () => {
      if (wrapper.currentState !== "running") return;
      void saveService.autosaveSram?.(engine, romId).catch(() => {
        /* best-effort, vedi persistSram */
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [saveService, romId, engine, wrapper]);

  // TSK-101 (US-053) — Notifica osservazionale ad App.tsx delle transizioni di
  // stato del Player (idle/loaded/running/paused). Effect dedicato e
  // disaccoppiato dalle ramificazioni di handlePlay/Pause/Resume/Stop: react
  // sincronizza `state` con `wrapper.currentState`, quindi è sufficiente
  // osservare `state` per coprire tutti i path (anche `useAppLifecycle` e
  // lifecycleTarget che chiamano `setState`). Una variabile esterna effimera
  // sarebbe equivalente; useEffect garantisce che il consumer riceva la nuova
  // identità DOPO il commit (rispetta R.M1: consumer in linea con la render
  // tree).
  useEffect(() => {
    onStateChange?.(state);
  }, [state, onStateChange]);

  const idle = state === "idle";
  const running = state === "running";
  const paused = state === "paused";

  // Senza una ROM vera non c'è nulla da avviare né da comandare.
  const hasGame = rom.rom.size > 0;
  const touchControls = inputMapping !== undefined && hasGame && isTouchDevice();
  const hudLabel = hasGame ? HUD_STATE_LABELS[state] : HUD_NO_GAME;
  const hasSidePane = saveService !== undefined || Boolean(aside);

  const fsLabel = fullscreen.isFullscreen
    ? "Esci da schermo intero"
    : "Schermo intero";

  // useId genera un id con caratteri ":" che NON sono validi in selettori CSS
  // senza escape: usiamo un data-attribute per agganciare la regola scoped.
  const scopeId = screenId.replace(/[^a-zA-Z0-9_-]/g, "");

  return (
    <section
      className="sb-player"
      aria-label="Gioco"
      data-touch={touchControls ? "true" : "false"}
    >
      <div
        className={cn(
          "sb-play-row mx-auto grid items-start gap-4 medium:gap-6",
          hasSidePane
            ? "max-w-[100rem] two-pane:grid-cols-[minmax(0,1fr)_22.5rem]"
            : "max-w-6xl",
        )}
      >
        <div className="sb-play-main flex min-w-0 flex-col items-center gap-3">
      {/* TSK-036 — regola scoped per il <canvas> reso dall'adapter all'interno
          del contenitore `.sb-screen`. width/height a 100% per riempire il
          box, object-fit dipende dall'aspect scelto (contain | fill).
          TSK-037 — `image-rendering` sul canvas (pixelated/auto) e overlay
          scanline (US-022): un elemento .sb-scanline sopra il canvas con un
          repeating-linear-gradient, pointer-events:none, posizionato in
          assoluto dentro `.sb-screen`. */}
      <style>{`
        .sb-screen[data-video-scope="${scopeId}"] {
          position: relative;
          /* TSK-105 — aspect-ratio invariante in ogni stato (idle/running/paused).
             Token locale soli-boy (non @soli92/solids DS); valore allineato a
             DEFAULT_SCREEN_ASPECT_RATIO in useVideoSettings.ts — modificare in
             sincronia. Lo style inline di videoSettingsToContainerStyle
             sovrascrive per "original"/"4:3"; per "stretch" nessun override
             inline → la CSS fallback garantisce altezza visibile (no jump).
             Fullscreen: la UA applica width:100%/height:100% sul container
             — aspect-ratio resta attivo ma il container si espande a tutto
             schermo (verificato, visual oracle pass TSK-105). */
          --sb-canvas-aspect: 3 / 2;
          aspect-ratio: var(--sb-canvas-aspect);
        }
        /* TSK-041 — host React-vuoto per il canvas imperativo: riempie
           l'intero box di .sb-screen cosi la resa visiva resta identica.
           position:absolute + inset:0 evita di influenzare il layout dei
           fratelli (placeholder testuale, overlay scanline). */
        .sb-screen[data-video-scope="${scopeId}"] .sb-canvas-host {
          position: absolute;
          inset: 0;
        }
        .sb-screen[data-video-scope="${scopeId}"] canvas {
          width: 100%;
          height: 100%;
          object-fit: ${canvasObjectFit};
          image-rendering: ${canvasImageRendering};
          display: block;
        }
        /* TSK-103 — Overlay icona pausa (UX-019): centrato sopra il canvas,
           non interagibile. */
        .sb-screen[data-video-scope="${scopeId}"] .sb-pause-overlay {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
        }
        ${
          // F-037-03: la regola dell'overlay viene serializzata SOLO quando il
          // filtro corrente lo richiede (filter=scanline). Quando l'overlay non
          // è reso, evitiamo di iniettare CSS morto. Le regole base (canvas
          // image-rendering/object-fit, .sb-canvas-host, position:relative)
          // restano sempre presenti.
          showScanlineOverlay
            ? `.sb-screen[data-video-scope="${scopeId}"] .sb-scanline {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: repeating-linear-gradient(
            to bottom,
            rgba(0, 0, 0, 0.25) 0px,
            rgba(0, 0, 0, 0.25) 1px,
            rgba(0, 0, 0, 0) 1px,
            rgba(0, 0, 0, 0) 3px
          );
          mix-blend-mode: multiply;
        }`
            : ""
        }
      `}</style>
      {/*
        Variante B — .sb-player-layout: wrapper che gestisce i tre layout:
        1. Portrait non-fullscreen: flex-column (schermo sopra, controlli touch sotto).
        2. Landscape non-fullscreen: flex-row 3-colonne (D-pad | schermo | tasti).
        3. Fullscreen: l'overlay è montato DENTRO .sb-screen (vedi sotto) — il
           wrapper è trasparente al layout (il fullscreen riguarda solo .sb-screen).
        Il TouchOverlay è figlio del wrapper (sibling di .sb-screen) in non-fullscreen;
        in fullscreen è figlio diretto di .sb-screen per restare nel fullscreen context.
      */}
      <div
        className={cn(
          // In verticale i figli partecipano direttamente alla colonna: schermo,
          // comandi, poi i tasti virtuali in fondo, a portata di pollice.
          "sb-player-layout contents landscape:relative landscape:flex landscape:w-full landscape:justify-center",
          fullscreen.isFullscreen && "sb-player-fullscreen",
        )}
        data-fullscreen={fullscreen.isFullscreen ? "true" : "false"}
      >
        <div
          ref={screenRef}
          className="sb-screen flex shrink-0 items-center justify-center overflow-hidden rounded-corner-lg border border-outline-variant bg-scrim"
          role="img"
          aria-label="Schermo di gioco"
          data-state={state}
          data-video-scope={scopeId}
          data-scale={String(effectiveSettings.scale)}
          data-aspect={effectiveSettings.aspect}
          data-filter={effectiveSettings.filter}
          style={screenStyle}
        >
          {/* TSK-041 — Host dedicato per il canvas imperativo dell'engine.
              NESSUN figlio React qui dentro: React non riconcilia il contenuto
              dell'host, quindi il <canvas> appeso da WasmBoyEngine.ensureCanvas
              non viene mai rimosso/clobberato da re-render del Player (es. il
              re-render che segue handleLoad in SaveStatePanel). Il selettore
              e2e `.sb-screen canvas` continua a matchare (il canvas resta
              discendente di `.sb-screen`). */}
          <div
            ref={canvasHostRef}
            className="sb-canvas-host"
            data-testid="sb-canvas-host"
            aria-describedby="sb-canvas-status"
          />
          {/* TSK-116 — Testo adiacente al canvas (R-03): contesto minimo per AT
              e utenti sighted. Annuncia titolo + stato con prefisso "Gioco corrente".
              Complementare all'HUD (stato breve): qui il focus è il contesto di gioco
              vicino al viewport WASM. */}
          <div
            id="sb-canvas-status"
            className="sb-canvas-status sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="sb-canvas-status"
          >
            Gioco corrente: {title ?? HUD_TITLE_IDLE} — {hudLabel}
          </div>
          {/* TSK-103 — Overlay icona pausa (UX-019): elemento puramente visivo
              centrato sopra il canvas quando `state === "paused"`. aria-hidden
              perché il cambio di stato è già annunciato dall'HUD aria-live. */}
          {paused && (
            <div
              className="sb-pause-overlay bg-scrim/50"
              aria-hidden="true"
              data-testid="pause-overlay"
            >
              <span className="flex size-20 items-center justify-center rounded-corner-full bg-primary text-primary-foreground">
                <Pause className="size-10 fill-current" />
              </span>
            </div>
          )}
          {/* Schermo spento: segnaposto visivo. Lo stato è già annunciato dall'HUD. */}
          {idle && (
            <div
              className="absolute inset-0 flex items-center justify-center bg-surface-container-highest text-on-surface-variant"
              aria-hidden="true"
            >
              <Gamepad2 className="size-16 short:size-12" strokeWidth={1.5} />
            </div>
          )}
          {/* TSK-037 — Overlay scanline (US-022): reso solo con filter=scanline.
              Dentro `.sb-screen` per ereditare lo scoping CSS sopra. Fratello
              (NON figlio) dell'host canvas: vedi TSK-041. */}
          {showScanlineOverlay && (
            <div
              className="sb-scanline"
              aria-hidden="true"
              data-testid="scanline-overlay"
            />
          )}
          {/* Variante B — fullscreen: TouchOverlay DENTRO .sb-screen per restare
              nel fullscreen context (requestFullscreen su .sb-screen include solo
              i figli diretti nel rendering fullscreen). Comportamento INCREMENT 3
              invariato: position:absolute; inset:0 ancorato al viewport di gioco.
              Montato solo se la composizione App inietta `inputMapping`. */}
          {inputMapping && hasGame && fullscreen.isFullscreen && (
            <TouchOverlay
              core={rom.core}
              inputMapping={inputMapping}
              storage={touchConfigStorage}
              hapticsEnabled={hapticsEnabled}
              hideWhenGamepad={hideOverlayWhenGamepad}
              gamepadConnected={gamepadConnected}
              isFullscreen={true}
            />
          )}
        </div>

        {/* Variante B — non-fullscreen: TouchOverlay FUORI da .sb-screen,
            sibling nel .sb-player-layout. In portrait: compare sotto lo schermo
            (flex-column del wrapper). In landscape: CSS 3-colonne posiziona D-pad
            a sinistra e pulsanti a destra tramite la classe sb-touch-landscape.
            Il componente riceve isFullscreen=false (default) per usare il layout
            in flusso (portrait) o landscape CSS.
            Montato solo in non-fullscreen e se `inputMapping` è presente. */}
        {inputMapping && hasGame && !fullscreen.isFullscreen && (
          <TouchOverlay
            core={rom.core}
            inputMapping={inputMapping}
            storage={touchConfigStorage}
            hapticsEnabled={hapticsEnabled}
            hideWhenGamepad={hideOverlayWhenGamepad}
            gamepadConnected={gamepadConnected}
            isFullscreen={false}
          />
        )}
      </div>
      {/* Barra del gioco: a sinistra titolo e stato (TSK-103/TSK-116: `aria-live`
          sul solo stato), a destra i comandi. TSK-106: 3 slot sempre presenti, così
          nessun pulsante cambia posto fra uno stato e l'altro. */}
      <div className="sb-player-bar flex w-full flex-col gap-2 medium:flex-row medium:items-center medium:justify-between medium:gap-3">
        <div
          className="flex min-w-0 items-center justify-between gap-3 medium:flex-col medium:items-start medium:gap-1 short:flex-row short:items-center short:gap-3"
          data-testid="sb-hud"
          aria-label="Stato giocatore"
          role="group"
        >
          <span className="sd-type-title-medium max-w-full truncate text-on-surface">
            {title ?? HUD_TITLE_IDLE}
          </span>
          <Badge
            // Senza transizione: a metà cambio colore il testo perde contrasto.
            className="transition-none"
            variant={running ? "default" : "secondary"}
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {hudLabel}
          </Badge>
        </div>
        <div
          className="sb-player-controls flex w-full shrink-0 medium:w-auto items-center gap-1 rounded-corner-full bg-surface-container-high p-1"
          data-testid="player-controls"
          role="group"
          aria-label="Controlli Player"
        >
          <div className="sb-slot sb-slot-primary flex-1" data-slot="primary">
            {(idle || state === "loaded") && (
              <Button
                className={PRIMARY_CONTROL}
                onClick={handlePlay}
                disabled={!hasGame}
                data-action="play"
              >
                <Play className="fill-current" aria-hidden="true" />
                Avvia
              </Button>
            )}
            {running && (
              <Button
                variant="tonal"
                className={PRIMARY_CONTROL}
                onClick={handlePause}
                data-action="pause"
              >
                <Pause className="fill-current" aria-hidden="true" />
                Pausa
              </Button>
            )}
            {paused && (
              <Button
                className={PRIMARY_CONTROL}
                onClick={handleResume}
                data-action="resume"
              >
                <Play className="fill-current" aria-hidden="true" />
                Riprendi
              </Button>
            )}
          </div>
          {/* In idle "Arresta" non è applicabile: resta il pulsante spento, fuori
              dall'albero di accessibilità e dall'ordine di tabulazione. */}
          <div className="sb-slot sb-slot-secondary" data-slot="secondary">
            {!idle ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-12"
                onClick={handleStop}
                aria-label="Arresta"
                title="Arresta"
                data-action="stop"
              >
                <Square className="fill-current" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-12"
                data-slot-placeholder="true"
                aria-hidden="true"
                tabIndex={-1}
                disabled
              >
                <Square className="fill-current" />
              </Button>
            )}
          </div>
          <div className="sb-slot sb-slot-fullscreen" data-slot="fullscreen">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-12"
              onClick={handleFullscreenToggle}
              disabled={!fullscreen.supported}
              aria-label={fsLabel}
              aria-pressed={fullscreen.isFullscreen}
              title={
                fullscreen.supported
                  ? fsLabel
                  : "Schermo intero non supportato dal browser"
              }
              data-action="fullscreen"
            >
              {fullscreen.isFullscreen ? (
                <Minimize aria-hidden="true" />
              ) : (
                <Maximize aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </div>
      {error && (
        <p className="sd-type-body-medium m-0 w-full text-destructive" role="alert">
          {error}
        </p>
      )}
        </div>
        {/* Riquadro laterale da 360px su desktop, sotto lo schermo altrove. */}
        {saveService ? (
          <SaveStatePanel
            className="save-panel-desktop min-w-0"
            engine={engine}
            saveService={saveService}
            romId={romId}
            currentCore={currentCore}
            isRunning={running}
          />
        ) : (
          aside
        )}
      </div>
    </section>
  );
}
