import { useEffect, useState } from "react";

/** Classi di finestra Material 3 usate dalla shell. */
export type WindowClass = "compact" | "medium" | "large";

const MEDIUM = "(min-width: 600px)";
const LARGE = "(min-width: 1200px) and (min-height: 500px)";

function matches(query: string): boolean {
  // jsdom non implementa matchMedia: senza media query vale il layout desktop.
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia(query)?.matches ?? true;
}

function read(): WindowClass {
  if (!matches(MEDIUM)) return "compact";
  return matches(LARGE) ? "large" : "medium";
}

/** Classe della finestra corrente, aggiornata a ogni resize o rotazione. */
export function useWindowClass(): WindowClass {
  const [value, setValue] = useState<WindowClass>(read);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const update = () => setValue(read());
    const lists = [MEDIUM, LARGE].map((q) => window.matchMedia(q));
    lists.forEach((l) => l?.addEventListener?.("change", update));
    return () => lists.forEach((l) => l?.removeEventListener?.("change", update));
  }, []);

  return value;
}
