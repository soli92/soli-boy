import { cn } from "@/lib/utils";
import type { UiTheme } from "./useTheme";

/**
 * Anteprima di un tema. `data-theme` sull'elemento fa risolvere i ruoli SoliDS
 * con i colori di quel tema, qualunque sia quello attivo.
 */
export function ThemeSwatch({ theme, className }: { theme: UiTheme; className?: string }) {
  return (
    <span
      data-theme={theme}
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 grid-cols-2 overflow-hidden rounded-corner-full border border-outline",
        className,
      )}
    >
      <span className="row-span-2 bg-surface" />
      <span className="bg-primary" />
      <span className="bg-tertiary" />
    </span>
  );
}
