// TSK-003 — FileLoader: selettore file + drag & drop (US-001).
// Carica una ROM fornita dall'utente e la importa via dominio (importRom, TSK-002).
// UI su componenti SoliDS. Errore comprensibile su file non valido.
//
// TSK-063 — Capacitor path: su mobile nativo l'elemento <input type="file">
// apre il picker di sistema (inclusi provider cloud Google Drive/iCloud) e
// fornisce già oggetti `File` tramite l'evento onChange — nessuna modifica al
// flusso principale. Il prop `onCapacitorUri` gestisce il caso in cui un file
// arrivi tramite URI esterna (deep-link, Android intent): legge il contenuto
// via Filesystem.readFile e lo converte in File prima di passarlo a handleFile.
// [^src: management/kanban/EP-007-esperienza-mobile/US-029-caricamento-file-mobile/TSK-063.md]

import { useEffect, useRef, useState } from "react";
import type { StoragePort } from "../../storage/port";
import { useRomImport } from "./useRomImport";
import {
  isCapacitorNative,
  readFileFromUri,
  filenameFromUri,
  type CapacitorFilesystemApi,
} from "./useCapacitorFilePicker";
// TSK-145 (US-095 / EP-020) — Migrazione CTA "Carica ROM" alla primitive Button
// (solids/shadcn). Il pattern `asChild` monta il <label> come Slot Radix con gli
// stili del Button (variant="default"), evitando wrapper HTML extra e preservando
// l'associazione nativa label↔input file (click sul label apre il picker).
// L'input è sibling (non figlio) del label, linkato via `htmlFor="file-input"`.
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FileLoaderProps {
  storage: StoragePort;
  /** Callback con l'id della ROM importata. */
  onImported?: (id: string) => void;
  /**
   * TSK-063 — Riceve un ref-callback con la funzione `handleCapacitorUri`,
   * così il parent (es. App) può invocarla quando riceve un Android intent o
   * un iOS deep-link contenente un file URI. No-op se non fornito.
   *
   * Esempio:
   *   const uriHandlerRef = useRef<((uri: string) => Promise<void>) | null>(null);
   *   <FileLoader registerUriHandler={(fn) => { uriHandlerRef.current = fn; }} .../>
   *   // Poi: uriHandlerRef.current?.("file:///storage/emulated/0/rom.gbc");
   */
  registerUriHandler?: (handler: (uri: string) => Promise<void>) => void;
  /**
   * TSK-063 — Iniettabile per i test (mock di `@capacitor/filesystem`).
   * In runtime non serve mai passarlo esplicitamente: viene caricato in modo
   * lazy da `readFileFromUri` via import dinamico. Presente solo per facilitare
   * l'iniezione del mock nel test senza dover mock-are l'intero modulo ESM.
   */
  _filesystemApi?: CapacitorFilesystemApi | null;
}

export function FileLoader({
  storage,
  onImported,
  registerUriHandler,
  _filesystemApi,
}: FileLoaderProps) {
  const { importFile: handleFile, error, setError } = useRomImport(storage, onImported);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // TSK-095 — Pattern "latest ref" per evitare stale closure.
  // Il handler URI è registrato nel parent al mount (listener Capacitor fuori
  // dal ciclo render di React) ma deve usare sempre l'ultima versione di
  // storage/onImported/_filesystemApi. Aggiorniamo `handlerRef.current` a ogni
  // render così la closure stabile (registrata una sola volta) delega sempre
  // all'implementazione corrente — niente listener duplicati, niente stale.
  const handlerRef = useRef<(uri: string) => Promise<void>>(async () => {});
  handlerRef.current = async (uri: string) => {
    if (!isCapacitorNative()) return;
    const filename = filenameFromUri(uri);
    const file = await readFileFromUri(uri, filename, _filesystemApi);
    if (!file) {
      setError("Impossibile leggere il file dal percorso indicato.");
      return;
    }
    await handleFile(file);
  };

  useEffect(() => {
    registerUriHandler?.((uri: string) => handlerRef.current(uri));
  }, [registerUriHandler]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-stretch gap-3">
        {/* L'input precede l'etichetta: `peer-focus-visible` porta sul pulsante
            l'anello di focus dell'input, che è nascosto alla vista. */}
        <input
          id="file-input"
          ref={inputRef}
          type="file"
          aria-label="Carica ROM"
          className="peer sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            // Permette di ripetere l'import dello stesso file dopo un errore.
            e.target.value = "";
          }}
        />
        <Button
          asChild
          size="lg"
          className="shrink-0 cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid pointer-coarse:flex-1 medium:pointer-coarse:flex-none"
        >
          <label htmlFor="file-input">
            <Upload aria-hidden="true" />
            Carica ROM
          </label>
        </Button>

        {/* Sui dispositivi touch non esiste il trascinamento: resta il pulsante. */}
        <div
          className={cn(
            "motion-m3 sd-type-body-medium flex min-h-14 flex-1 cursor-pointer items-center justify-center rounded-corner-lg border-2 border-dashed border-outline px-4 text-center text-on-surface-variant focus-ring pointer-coarse:hidden",
            dragging && "border-primary bg-primary-container text-primary-container-foreground",
          )}
          role="button"
          tabIndex={0}
          aria-label="Trascina qui una ROM"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          onKeyDown={(e) => {
            // TSK-020 / REACT-A11Y-001: attivazione da tastiera → apre il selettore file.
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
        >
          Trascina qui una ROM
        </div>
      </div>

      {error && (
        <p className="sd-type-body-medium m-0 text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
