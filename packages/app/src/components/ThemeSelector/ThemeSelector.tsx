// TSK-044 (US-036) — ThemeSelector: scelta estesa del tema UI in Impostazioni.
// RadioGroup (Radix) controllato: `data-theme` su `<html>` e persistenza sono
// gestiti dall'hook `useTheme` a livello App, non da questo componente.

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ThemeSwatch } from "./ThemeSwatch";
import { UI_THEMES, UI_THEME_LABELS } from "./useTheme";

export interface ThemeSelectorProps {
  /** Tema correntemente applicato (string per non vincolare i consumer ai soli `UiTheme`). */
  theme: string;
  /** Callback invocata ad ogni cambio. */
  onThemeChange: (theme: string) => void;
}

export function ThemeSelector({ theme, onThemeChange }: ThemeSelectorProps) {
  return (
    <RadioGroup
      value={theme}
      onValueChange={onThemeChange}
      className="grid grid-cols-1 gap-2 medium:grid-cols-2 expanded:grid-cols-3"
      aria-label="Tema dell'interfaccia"
      data-testid="sb-theme-select"
    >
      {UI_THEMES.map((t) => (
        <label
          key={t}
          htmlFor={`theme-${t}`}
          className="state-layer motion-m3 sd-type-body-large flex min-h-14 cursor-pointer items-center gap-3 rounded-corner-md border border-outline-variant px-4 text-on-surface has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary has-[[data-state=checked]]:text-secondary-foreground"
        >
          <RadioGroupItem value={t} id={`theme-${t}`} />
          <span className="flex-1">{UI_THEME_LABELS[t]}</span>
          <ThemeSwatch theme={t} />
        </label>
      ))}
    </RadioGroup>
  );
}
