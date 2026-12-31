// Pannello mostrato in Play quando nessun gioco è selezionato: accetta davvero un
// file (trascinato o scelto) e avvia il gioco, oppure porta alla Libreria.

import { useRef, useState } from "react";
import { FolderOpen, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import type { StoragePort } from "../../storage/port";
import { useRomImport } from "../FileLoader/useRomImport";

export interface PlayIdlePanelProps {
  storage: StoragePort;
  /** ROM importata: riceve il suo id. */
  onImported: (id: string) => void;
  onOpenLibrary: () => void;
}

export function PlayIdlePanel({ storage, onImported, onOpenLibrary }: PlayIdlePanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { importFile, error } = useRomImport(storage, onImported);

  return (
    <Empty
      data-testid="play-idle-drop-zone"
      className={cn(
        "drop-zone motion-m3 flex-none gap-4 border-2 border-outline bg-surface-container-low p-6",
        dragging && "border-primary bg-primary-container",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void importFile(file);
      }}
    >
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Upload aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>Carica una ROM per iniziare</EmptyTitle>
        <EmptyDescription>
          <span className="pointer-coarse:hidden">Trascina qui un file .gb, .gbc o .gba, oppure sceglilo.</span>
          <span className="hidden pointer-coarse:inline">Scegli un file .gb, .gbc o .gba dal dispositivo.</span>
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">
        <input
          ref={inputRef}
          type="file"
          hidden
          data-testid="play-rom-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importFile(file);
          }}
        />
        <Button type="button" onClick={() => inputRef.current?.click()}>
          <FolderOpen aria-hidden="true" />
          Scegli file
        </Button>
        <Button type="button" variant="outline" onClick={onOpenLibrary}>
          Vai alla Libreria
        </Button>
      </EmptyContent>
      {error && (
        <p role="alert" className="sd-type-body-medium m-0 text-destructive">
          {error}
        </p>
      )}
    </Empty>
  );
}
