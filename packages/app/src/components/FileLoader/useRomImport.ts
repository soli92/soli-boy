import { useState } from "react";
import type { StoragePort } from "../../storage/port";
import { importRom } from "../../domain/rom-library";

/** Legge i primi byte per la conferma da contenuto, in modo difensivo (jsdom non ha Blob.arrayBuffer). */
async function readHeader(file: Blob): Promise<Uint8Array | undefined> {
  const head = file.slice(0, 0x100);
  if (typeof head.arrayBuffer !== "function") return undefined;
  try {
    return new Uint8Array(await head.arrayBuffer());
  } catch {
    return undefined;
  }
}

/**
 * Importa una ROM fornita dall'utente (US-001) ed espone l'errore da mostrare.
 * Condiviso fra il caricatore in Libreria e il pannello iniziale di Play.
 */
export function useRomImport(storage: StoragePort, onImported?: (id: string) => void) {
  const [error, setError] = useState<string | null>(null);

  async function importFile(file: File) {
    setError(null);
    try {
      const header = await readHeader(file);
      const res = await importRom(file.name, file, storage, header);
      if (res.ok) onImported?.(res.id);
      else setError(res.reason);
    } catch (err) {
      // TSK-097 — Guard runtime inattesi (es. IDB closed, TypeError da storage).
      // Senza questo wrap l'eccezione diventerebbe Promise rejected non gestita
      // e l'utente non vedrebbe alcun feedback.
      if (import.meta.env.DEV) console.error("useRomImport.importFile:", err);
      setError("Errore inatteso durante l'importazione — riprovare");
    }
  }

  return { importFile, error, setError };
}
