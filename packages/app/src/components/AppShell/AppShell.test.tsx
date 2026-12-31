import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

/** matchMedia minimale su larghezza e altezza, con notifica ai listener. */
function stubViewport(width: number, height: number) {
  const listeners = new Set<() => void>();
  const size = { width, height };
  const evaluate = (q: string) => {
    const w = /min-width: (\d+)px/.exec(q);
    const h = /min-height: (\d+)px/.exec(q);
    return (!w || size.width >= Number(w[1])) && (!h || size.height >= Number(h[1]));
  };
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: evaluate(q),
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  }));
  return (w: number, h: number) => {
    size.width = w;
    size.height = h;
    act(() => listeners.forEach((cb) => cb()));
  };
}

function Shell({ onTabChange = vi.fn() }: { onTabChange?: (t: string) => void }) {
  return (
    <AppShell activeTab="play" onTabChange={onTabChange} theme="90s-party" onThemeChange={vi.fn()}>
      <p data-testid="content">contenuto</p>
    </AppShell>
  );
}

describe("AppShell", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it("mostra il logo Soli-boy (US-039) e le quattro sezioni", () => {
    stubViewport(1440, 900);
    render(<Shell />);
    expect(screen.getByRole("img", { name: "Soli-boy" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual([
      "Play",
      "Libreria",
      "Impostazioni",
      "Info & Privacy",
    ]);
  });

  it("usa la barra in basso su telefono e la rail da 600px", () => {
    const resize = stubViewport(390, 844);
    render(<Shell />);
    const tablist = () => screen.getByRole("tablist", { name: "Sezioni app" });
    expect(tablist()).toHaveAttribute("data-slot", "navigation-bar");
    resize(820, 1180);
    expect(tablist()).toHaveAttribute("data-slot", "navigation-rail");
    expect(tablist()).toHaveAttribute("data-expanded", "false");
    resize(1440, 900);
    expect(tablist()).toHaveAttribute("data-expanded", "true");
  });

  it("non rimonta il contenuto ruotando il telefono", () => {
    const resize = stubViewport(390, 844);
    render(<Shell />);
    const before = screen.getByTestId("content");
    resize(844, 390);
    expect(screen.getByTestId("content")).toBe(before);
  });

  it("notifica il cambio di sezione", () => {
    stubViewport(390, 844);
    const onTabChange = vi.fn();
    render(<Shell onTabChange={onTabChange} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Libreria" }), { button: 0 });
    expect(onTabChange).toHaveBeenCalledWith("library");
  });
});
