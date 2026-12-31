import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { StoragePort } from "../../storage/port";
import { PlayIdlePanel } from "./PlayIdlePanel";

const storage = () =>
  ({
    listRoms: vi.fn(async () => []),
    listRomsMeta: vi.fn(async () => []),
    getRom: vi.fn(async () => undefined),
    putRom: vi.fn(async () => undefined),
    addRom: vi.fn(async () => "id-1"),
    removeRom: vi.fn(async () => undefined),
  }) as unknown as StoragePort;

describe("PlayIdlePanel", () => {
  it("importa la ROM trascinata", async () => {
    const onImported = vi.fn();
    render(<PlayIdlePanel storage={storage()} onImported={onImported} onOpenLibrary={vi.fn()} />);
    fireEvent.drop(screen.getByTestId("play-idle-drop-zone"), {
      dataTransfer: { files: [new File(["rom"], "tetris.gb")] },
    });
    await waitFor(() => expect(onImported).toHaveBeenCalledWith("id-1"));
  });

  it("spiega perché un file non è valido", async () => {
    const onImported = vi.fn();
    render(<PlayIdlePanel storage={storage()} onImported={onImported} onOpenLibrary={vi.fn()} />);
    fireEvent.change(screen.getByTestId("play-rom-input"), {
      target: { files: [new File(["x"], "foto.png")] },
    });
    expect(await screen.findByRole("alert")).not.toBeEmptyDOMElement();
    expect(onImported).not.toHaveBeenCalled();
  });

  it("porta alla Libreria", () => {
    const onOpenLibrary = vi.fn();
    render(<PlayIdlePanel storage={storage()} onImported={vi.fn()} onOpenLibrary={onOpenLibrary} />);
    fireEvent.click(screen.getByRole("button", { name: "Vai alla Libreria" }));
    expect(onOpenLibrary).toHaveBeenCalledOnce();
  });
});
