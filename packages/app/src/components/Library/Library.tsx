// TSK-012 — Library: griglia delle ROM persistite (US-004/US-007).
// TSK-038 — UI ricerca per titolo + filtro piattaforma (US-008).
// TSK-039 — Copertina gioco (US-009): mostra coverBlob (se presente) o un
// segnaposto coerente col DS (.sb-art con iniziale del titolo); controllo
// per caricare una cover dall'utente (file input image/*) → setCover →
// refresh della tile. Nessun fetch esterno (US-033 privacy on-device).
// UI su componenti SoliDS. Il logo sta nella shell (AppShell), non qui.

import { useCallback, useEffect, useMemo, useState } from "react";
// TSK-147 (US-096 / EP-020) — search input + platform chips migrati alle
// primitive solids/shadcn: Input + Label per la ricerca, ToggleGroup (Radix)
// per il filtro piattaforma. Nota semantica ARIA: Radix ToggleGroup Root
// espone role="group" (non "radiogroup") e gli items sono toggle button con
// `aria-pressed` (non radio). L'`aria-label` "Filtra per piattaforma" resta
// invariato e l'accessible name di ciascun item mappa 1:1 al PLATFORM_LABELS
// preesistente. Vedi Library.test.tsx per la coerenza dei query getByRole.
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
// TSK-148 (US-096 / EP-020) — RemoveRomConfirmDialog migrato a Radix AlertDialog.
// TSK-156 (EP-020 Wave D) — SaveStatePanel delete dialog migrato ad AlertDialog.
// Il ruolo ARIA passa da "dialog" a "alertdialog": più corretto per una
// conferma distruttiva (l'utente deve confermare prima di procedere) — coerente
// con il pattern EP-020. Vedi Library.test.tsx per la coerenza dei query
// getByRole (aggiornati a "alertdialog").
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { ImagePlus, LibraryBig, Search, SearchX, Trash2 } from "lucide-react";
import type { Platform } from "../../domain/types";
import type { CoverPort, StoragePort } from "../../storage/port";
import type { RomMeta, RomRecord } from "../../storage/types";

export interface LibraryProps {
  /**
   * Porta combinata: lettura ROM (StoragePort) + aggiornamento copertina
   * (CoverPort). Tenute disgiunte nel contratto per interface segregation
   * (consumer ROM-only non vedono setCover); qui le componiamo nel prop.
   */
  storage: StoragePort & CoverPort;
  /**
   * Invocato alla selezione di un gioco. Riceve il `RomRecord` **completo**
   * (incluso `fileBlob`) caricato lazy via `storage.getRom(id)`: la Library
   * stessa lista solo i metadati (TSK-075, F-2 CQRL TSK-054), il `fileBlob`
   * viene materializzato on-demand al click — è ciò di cui il Player necessita.
   *
   * Se `getRom` fallisce o ritorna `undefined` (ROM rimossa nel frattempo),
   * il click è no-op (l'errore viene loggato in console — non vogliamo
   * smontare la libreria per un evento puntuale non-fatale, parità con la
   * gestione di `coverError`).
   */
  onSelect?: (rom: RomRecord) => void;
  /**
   * TSK-107 (US-056) — ID della ROM attualmente in esecuzione (da App `selected?.id`).
   * Se assente, nessuna tile mostra il badge "In gioco".
   */
  activeRomId?: string;
  /**
   * TSK-108 (US-056) — Invocato prima di `storage.removeRom` quando la ROM
   * rimossa è quella in esecuzione (App ferma il Player e azzera `selected`).
   */
  onBeforeRemove?: (romId: string) => void | Promise<void>;
}

/** Valore "tutte le piattaforme" del filtro. */
const ALL: "ALL" = "ALL";
type PlatformFilter = typeof ALL | Platform;

/** Etichette UI per il filtro piattaforma. */
const PLATFORM_LABELS: Record<PlatformFilter, string> = {
  ALL: "Tutte",
  GB: "GB",
  GBC: "GBC",
  GBA: "GBA",
  ARCADE: "Arcade",
};

/** Ordine canonico dei chip (GB e GBC condividono il chip GB-GBC della spec). */
const PLATFORM_ORDER: Platform[] = ["GB", "GBC", "GBA", "ARCADE"];

/** Tono del segnaposto: distingue a colpo d'occhio la piattaforma. */
const PLATFORM_TONE: Record<Platform, string> = {
  GB: "bg-primary-container text-primary-container-foreground",
  GBC: "bg-tertiary-container text-tertiary-container-foreground",
  GBA: "bg-secondary text-secondary-foreground",
  ARCADE: "bg-inverse text-inverse-foreground",
};

/** Colonne: 2 su telefono, 3 da 600px, 4 da 768px, 5 da 1200px, 6 da 1600px. */
const GRID =
  "grid grid-cols-2 gap-3 medium:grid-cols-3 md:max-large:grid-cols-4 large:grid-cols-5 large:gap-4 extra-large:grid-cols-6";

export function Library({ storage, onSelect, activeRomId, onBeforeRemove }: LibraryProps) {
  // TSK-075 — la Library lista i **metadati** (senza fileBlob). Sul NativeFsAdapter
  // elimina N round-trip IPC `readFile` sui binari ROM al caricamento (F-2 CQRL
  // TSK-054). Il `fileBlob` viene caricato lazy via `storage.getRom(id)` al click
  // (vedi handler `handleSelect` sotto).
  const [roms, setRoms] = useState<RomMeta[] | null>(null);
  // `error` è riservato ESCLUSIVAMENTE al fallimento di listRomsMeta (smonta la
  // griglia): F-039-01 separa l'errore non-fatale dell'upload copertina in
  // `coverError`, che viene reso come alert sopra la <ul> senza smontarla
  // (l'utente non perde lista/filtri/scroll).
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<RomMeta | null>(null);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<PlatformFilter>(ALL);

  useEffect(() => {
    let active = true;
    // F-038-02: al cambio identità di `storage` resettiamo i filtri (UI coerente
    // con il nuovo dataset) e lo stato di errore.
    setQuery("");
    setPlatform(ALL);
    setError(null);
    setCoverError(null);
    storage
      .listRomsMeta()
      .then((r) => {
        if (active) setRoms(r);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Impossibile caricare la libreria: ${msg}`);
      });
    return () => {
      active = false;
    };
  }, [storage]);

  // Piattaforme effettivamente presenti nella libreria — il filtro mostra solo
  // chip rilevanti (oltre a "Tutte"). Ordinato in modo stabile.
  const availablePlatforms = useMemo<Platform[]>(() => {
    if (!roms) return [];
    const present = new Set(roms.map((r) => r.platform));
    return PLATFORM_ORDER.filter((p) => present.has(p));
  }, [roms]);

  // Filtro in-memory: case-insensitive sul titolo + match piattaforma.
  // `useMemo` evita re-render inutili durante la digitazione.
  // F-038-04: presupposto architetturale — dataset piccolo già caricato
  // interamente in memoria. Per dataset grandi esiste StoragePort.listRomsMeta(filter)
  // (architecture-overview §EP-002).
  const filtered = useMemo<RomMeta[]>(() => {
    if (!roms) return [];
    const q = query.trim().toLowerCase();
    return roms.filter((r) => {
      if (platform !== ALL && r.platform !== platform) return false;
      if (q.length > 0 && !r.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [roms, query, platform]);

  // TSK-075 — selezione: la Library tiene solo metadati; il `fileBlob` serve al
  // Player → lo materializziamo on-demand qui via `getRom(id)`. Path lazy: una
  // singola `readFile` IPC al click invece di N readFile al caricamento.
  // Se la ROM è sparita (race con removeRom) o `getRom` fallisce, no-op
  // graceful (log in console — non scaliamo a `error` che smonterebbe la lista).
  const handleSelect = useCallback(
    async (meta: RomMeta) => {
      if (!onSelect) return;
      try {
        const full = await storage.getRom(meta.id);
        if (full) onSelect(full);
        else console.warn(`Library: ROM ${meta.id} non trovata al momento del click`);
      } catch (err: unknown) {
        console.warn(`Library: getRom(${meta.id}) fallito:`, err);
      }
    },
    [storage, onSelect],
  );

  // TSK-039 — handler upload copertina: persiste via setCover, poi aggiorna
  // localmente la entry in `roms` per refreshare la tile senza ri-listare
  // l'intera libreria (evita flicker e mantiene scroll/filtri stabili).
  // F-039-01: errore non-fatale → `coverError`, NON `error` (che smonterebbe
  // l'intera griglia). F-039-02: `useCallback` per referenza stabile verso
  // GameTile (riduce re-render delle tile).
  const handleCoverChange = useCallback(
    async (romId: string, file: File) => {
      setCoverError(null);
      try {
        await storage.setCover(romId, file);
        setRoms((prev) =>
          prev
            ? prev.map((r) => (r.id === romId ? { ...r, coverBlob: file } : r))
            : prev,
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setCoverError(`Impossibile aggiornare la copertina: ${msg}`);
      }
    },
    [storage],
  );

  const handleRemoveRequest = useCallback((meta: RomMeta) => {
    setPendingRemove(meta);
  }, []);

  const handleRemoveCancel = useCallback(() => {
    setPendingRemove(null);
  }, []);

  const handleRemoveConfirm = useCallback(async () => {
    if (!pendingRemove) return;
    const { id, title } = pendingRemove;
    const snapshot = roms;
    setPendingRemove(null);
    setRoms((prev) => (prev ? prev.filter((r) => r.id !== id) : prev));
    setCoverError(null);
    try {
      await onBeforeRemove?.(id);
      await storage.removeRom(id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (snapshot) setRoms(snapshot);
      setCoverError(`Impossibile rimuovere "${title}" dalla libreria: ${msg}`);
    }
  }, [pendingRemove, roms, onBeforeRemove, storage]);

  if (error !== null)
    return (
      <section aria-label="Libreria giochi">
        <p className="sd-type-body-medium m-0 rounded-corner-md bg-destructive-container p-4 text-destructive-container-foreground" role="alert">
          {error}
        </p>
      </section>
    );
  if (roms === null)
    return (
      <section aria-label="Libreria giochi" aria-busy="true">
        <p className="sr-only">Caricamento libreria…</p>
        <div className={GRID} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-corner-md" />
          ))}
        </div>
      </section>
    );
  if (roms.length === 0)
    return (
      <section aria-label="Libreria giochi" className="flex">
        <Empty className="bg-surface-container-low">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LibraryBig aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>La libreria è vuota</EmptyTitle>
            <EmptyDescription>Nessun gioco. Carica una ROM per iniziare.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    );

  return (
    <section aria-label="Libreria giochi" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 medium:flex-row medium:items-center">
        <div className="relative min-w-0 flex-1">
          <Label htmlFor="library-search" className="sr-only">
            Cerca per titolo
          </Label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-on-surface-variant"
            aria-hidden="true"
          />
          <Input
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca per titolo…"
            className="pl-12"
          />
        </div>

        {/*
          Radix ToggleGroup type="single": onValueChange riceve "" quando si preme
          l'item già attivo. Ignoriamo il valore vuoto: un filtro è sempre attivo.
        */}
        <ToggleGroup
          type="single"
          value={platform}
          onValueChange={(v) => {
            if (v) setPlatform(v as PlatformFilter);
          }}
          aria-label="Filtra per piattaforma"
          className="w-full medium:w-fit [&>*]:flex-1"
        >
          <ToggleGroupItem value={ALL} aria-label={PLATFORM_LABELS.ALL} className="h-12">
            {PLATFORM_LABELS.ALL}
          </ToggleGroupItem>
          {availablePlatforms.map((p) => (
            <ToggleGroupItem key={p} value={p} aria-label={PLATFORM_LABELS[p]} className="h-12">
              {PLATFORM_LABELS[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {coverError !== null && (
        <p className="sd-type-body-medium m-0 rounded-corner-md bg-destructive-container p-4 text-destructive-container-foreground" role="alert">
          {coverError}
        </p>
      )}

      {filtered.length === 0 ? (
        <Empty role="status">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX aria-hidden="true" />
            </EmptyMedia>
            <EmptyDescription>Nessun risultato per i filtri selezionati.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className={cn(GRID, "m-0 list-none p-0")} aria-label="Risultati libreria">
          {filtered.map((rom) => (
            <li key={rom.id} className="min-w-0">
              <GameTile
                rom={rom}
                isActive={activeRomId !== undefined && rom.id === activeRomId}
                onSelect={() => void handleSelect(rom)}
                onCoverChange={(file) => void handleCoverChange(rom.id, file)}
                onRemove={() => handleRemoveRequest(rom)}
              />
            </li>
          ))}
        </ul>
      )}
      {/*
        TSK-148 — AlertDialog Radix (portal + focus trap + Esc + overlay nativi).
        Sempre montato; visibilità pilotata da `open`. `onOpenChange(false)` è
        invocato da Radix su: click backdrop, tasto Esc, click Cancel/Action —
        centralizza la reset di `pendingRemove` senza handler custom onClick sui
        pulsanti (l'onClick di AlertDialogAction resta necessario per invocare
        il side-effect di conferma prima della chiusura).
      */}
      <AlertDialog
        open={pendingRemove !== null}
        onOpenChange={(open) => {
          if (!open) handleRemoveCancel();
        }}
      >
        <AlertDialogContent
          data-testid="remove-rom-dialog"
          aria-describedby="remove-rom-desc"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              Rimuovere {pendingRemove?.title} dalla libreria?
            </AlertDialogTitle>
            <AlertDialogDescription id="remove-rom-desc">
              {pendingRemove &&
              activeRomId !== undefined &&
              pendingRemove.id === activeRomId
                ? "Stai rimuovendo il gioco attualmente in esecuzione. Verrà fermato."
                : "La ROM verrà eliminata dal dispositivo. I save state associati potrebbero restare orfani."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => void handleRemoveConfirm()}
            >
              Rimuovi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

// Tile gioco (US-009): la copertina è il bersaglio principale. Il pulsante di
// selezione si estende su tutta la tile (`after:inset-0`), copertina e rimozione
// restano sopra di esso. L'accessible name del pulsante è "titolo piattaforma".

interface GameTileProps {
  rom: RomMeta;
  /** TSK-107 — tile della ROM attualmente in esecuzione. */
  isActive?: boolean;
  onSelect: () => void;
  onCoverChange: (file: File) => void;
  /** TSK-108 — apre il dialog di conferma rimozione. */
  onRemove: () => void;
}

function GameTile({ rom, isActive = false, onSelect, onCoverChange, onRemove }: GameTileProps) {
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!rom.coverBlob) {
      setCoverUrl(null);
      return;
    }
    // URL.createObjectURL può non essere disponibile in tutti gli ambienti di
    // test (jsdom legacy) — fallback difensivo a null. In prod (browser/WebView)
    // è sempre definito.
    if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      setCoverUrl(null);
      return;
    }
    const url = URL.createObjectURL(rom.coverBlob);
    setCoverUrl(url);
    // Cleanup: revoke per evitare memory leak quando la tile viene rimontata
    // o la coverBlob cambia.
    return () => {
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    };
  }, [rom.coverBlob]);

  // Iniziale per il segnaposto: prima lettera del titolo (uppercase) o "?".
  const initial = (rom.title.trim()[0] ?? "?").toUpperCase();

  return (
    <Card
      variant="filled"
      className={cn(
        "motion-m3 relative flex h-full flex-col overflow-hidden",
        isActive && "outline-2 outline-offset-2 outline-primary outline-solid",
      )}
      data-active={isActive ? "true" : "false"}
      data-testid={`sb-tile-${rom.id}`}
    >
      <span
        className={cn(
          "sb-art flex aspect-square w-full items-center justify-center overflow-hidden",
          PLATFORM_TONE[rom.platform],
        )}
      >
        {rom.coverBlob && coverUrl ? (
          <img src={coverUrl} alt={rom.title} className="size-full object-cover" />
        ) : (
          <span className="sd-type-display-large" aria-hidden="true">
            {initial}
          </span>
        )}
      </span>
      {isActive && (
        <Badge
          variant="default"
          className="absolute left-2 top-2"
          data-testid="sb-tile-in-game-badge"
        >
          In gioco
        </Badge>
      )}

      <div className="flex flex-1 flex-col gap-1 p-3 pb-1">
        <button
          type="button"
          className="sd-type-title-small m-0 line-clamp-2 cursor-pointer border-0 bg-transparent p-0 text-left text-on-surface [overflow-wrap:anywhere] outline-none after:absolute after:inset-0 after:rounded-corner-md after:content-[''] hover:after:bg-on-surface/8 focus-visible:after:shadow-[inset_0_0_0_3px_var(--ring)]"
          onClick={onSelect}
          data-testid={`sb-select-rom-${rom.id}`}
          aria-label={`${rom.title} ${rom.platform}`}
          title={rom.title}
        >
          {rom.title}
        </button>
        <div className="mt-auto flex items-center justify-between">
          <span className="sd-type-label-medium text-on-surface-variant">{rom.platform}</span>
          <div className="relative z-10 -mr-2 flex">
            {/* L'accessible name dell'input porta il titolo: ripeterlo come testo
                lo duplicherebbe nel DOM. */}
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-11 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid"
              title="Cambia copertina"
            >
              <label>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label={`Cambia copertina di ${rom.title}`}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onCoverChange(f);
                    // Reset: riselezionare lo stesso file rilancia onChange.
                    e.target.value = "";
                  }}
                />
                <ImagePlus aria-hidden="true" />
              </label>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              onClick={onRemove}
              aria-label={`Rimuovi ${rom.title} dalla libreria`}
              title="Rimuovi"
              data-testid={`sb-remove-rom-${rom.id}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
