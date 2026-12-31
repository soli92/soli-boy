// Cambio tema rapido, sempre disponibile nella shell: menu con i 12 temi SoliDS.
// La scelta estesa, con la stessa lista, sta in Impostazioni → Aspetto.

import { Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeSwatch } from "./ThemeSwatch";
import { UI_THEMES, UI_THEME_LABELS, type UiTheme } from "./useTheme";

export interface ThemeSwitcherProps {
  theme: UiTheme;
  onThemeChange: (next: string) => void;
  /** Mostra il nome del tema accanto all'icona (rail estesa). */
  showLabel?: boolean;
}

export function ThemeSwitcher({ theme, onThemeChange, showLabel = false }: ThemeSwitcherProps) {
  const label = UI_THEME_LABELS[theme];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={showLabel ? "outline" : "ghost"}
          size={showLabel ? "default" : "icon"}
          className={showLabel ? "theme-switcher h-12 w-full justify-start" : "theme-switcher size-12"}
          aria-label={`Tema: ${label}. Cambia tema`}
        >
          <Palette aria-hidden="true" />
          {showLabel && <span className="truncate">{label}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Tema</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={onThemeChange}>
          {UI_THEMES.map((t) => (
            <DropdownMenuRadioItem key={t} value={t}>
              <span className="flex-1">{UI_THEME_LABELS[t]}</span>
              <ThemeSwatch theme={t} className="size-6" />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
