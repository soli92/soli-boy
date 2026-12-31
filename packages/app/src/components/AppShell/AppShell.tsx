// Shell dell'app su scaffold SoliDS (Material 3): barra in alto + navigation bar
// sotto i 600px, navigation rail da 600px, rail estesa con etichette da 1200px.
// La navigazione resta un tablist WAI-ARIA (Radix Tabs): i componenti del design
// system forniscono l'aspetto, Radix ruoli, stato e frecce della tastiera.

import { useEffect, useRef, type ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { Gamepad2, Info, LibraryBig, Settings2, type LucideIcon } from "lucide-react";
import { Logo } from "./Logo";
import { NavigationBar, NavigationBarItem } from "@/components/ui/navigation-bar";
import { NavigationRail, NavigationRailItem } from "@/components/ui/navigation-rail";
import { Scaffold } from "@/components/ui/scaffold";
import { useWindowClass } from "@/hooks/use-window-class";
import { ThemeSwitcher } from "../ThemeSelector/ThemeSwitcher";
import type { UiTheme } from "../ThemeSelector/useTheme";

/** Le 4 destinazioni dell'app. `short` è l'etichetta visibile dove lo spazio è poco. */
export const TABS: ReadonlyArray<{
  id: Tab;
  label: string;
  short?: string;
  icon: LucideIcon;
}> = [
  { id: "play", label: "Play", icon: Gamepad2 },
  { id: "library", label: "Libreria", icon: LibraryBig },
  { id: "settings", label: "Impostazioni", icon: Settings2 },
  { id: "info", label: "Info & Privacy", short: "Info", icon: Info },
];

export type Tab = "play" | "library" | "settings" | "info";

export interface AppShellProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  theme: UiTheme;
  onThemeChange: (next: string) => void;
  /** Contenuto fisso sotto i pannelli (banner privacy): non copre mai la pagina. */
  footer?: ReactNode;
  /** Pannelli `TabsContent`. */
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onTabChange,
  theme,
  onThemeChange,
  footer,
  children,
}: AppShellProps) {
  const windowClass = useWindowClass();
  const compact = windowClass === "compact";
  const expanded = windowClass === "large";

  // I pannelli condividono lo stesso scroll: ogni sezione si apre dall'inizio.
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [activeTab]);

  const themeSwitcher = (
    <ThemeSwitcher theme={theme} onThemeChange={onThemeChange} showLabel={expanded} />
  );

  // `main` occupa sempre la stessa posizione fra i figli: ruotando il telefono si
  // passa da barra a rail senza rimontare il Player (e perdere la partita).
  return (
    <TabsPrimitive.Root
      asChild
      value={activeTab}
      onValueChange={(value) => onTabChange(value as Tab)}
      orientation={compact ? "horizontal" : "vertical"}
    >
      <Scaffold className="proto-root sb-app bg-surface text-on-surface">
        {compact ? (
          <header className="sd-scaffold-bar-top sb-app-header flex h-[calc(4rem+env(safe-area-inset-top,0px))] items-center justify-between bg-surface pl-4 pr-2">
            <h1 className="m-0">
              <Logo />
            </h1>
            {themeSwitcher}
          </header>
        ) : (
          <header className="sd-scaffold-rail-start sb-app-header sb-app-rail flex min-h-0 flex-col items-center gap-2 overflow-y-auto bg-surface-container pt-4 pb-3 short:gap-0 short:py-2">
            <h1 className="m-0 px-3">
              <Logo wordmark={expanded} className={expanded ? undefined : "size-12 short:size-9"} />
            </h1>
            <TabsPrimitive.List asChild aria-label="Sezioni app">
              <NavigationRail
                expanded={expanded}
                className="bg-transparent short:py-1 short:[&_[data-slot=navigation-rail-items]]:gap-0"
              >
                {TABS.map(({ id, label, short, icon: Icon }) => (
                  <TabsPrimitive.Trigger key={id} value={id} asChild>
                    <NavigationRailItem
                      active={activeTab === id}
                      icon={<Icon aria-hidden="true" />}
                      label={expanded ? label : (short ?? label)}
                      aria-label={label}
                    />
                  </TabsPrimitive.Trigger>
                ))}
              </NavigationRail>
            </TabsPrimitive.List>
            <div className="mt-auto flex w-full justify-center px-3">{themeSwitcher}</div>
          </header>
        )}

        <main ref={mainRef} className="sb-app-main py-4 medium:py-6 short:py-2">{children}</main>

        <div className="sd-scaffold-bar-bottom bg-surface-container">
          {footer}
          {compact && (
            <TabsPrimitive.List asChild aria-label="Sezioni app">
              <NavigationBar>
                {TABS.map(({ id, label, short, icon: Icon }) => (
                  <TabsPrimitive.Trigger key={id} value={id} asChild>
                    <NavigationBarItem
                      active={activeTab === id}
                      icon={<Icon aria-hidden="true" />}
                      label={short ?? label}
                      aria-label={label}
                    />
                  </TabsPrimitive.Trigger>
                ))}
              </NavigationBar>
            </TabsPrimitive.List>
          )}
        </div>
      </Scaffold>
    </TabsPrimitive.Root>
  );
}
