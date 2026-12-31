import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { UI_THEMES, UI_THEME_LABELS } from "./useTheme";

function open() {
  fireEvent.keyDown(screen.getByRole("button", { name: /cambia tema/i }), { key: "Enter" });
}

describe("ThemeSwitcher", () => {
  it("annuncia il tema corrente nel pulsante", () => {
    render(<ThemeSwitcher theme="cyberpunk" onThemeChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Tema: Cyberpunk. Cambia tema" })).toBeInTheDocument();
  });

  it("elenca tutti i temi SoliDS e segna quello attivo", () => {
    render(<ThemeSwitcher theme="dark" onThemeChange={vi.fn()} />);
    open();
    expect(screen.getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual(
      UI_THEMES.map((t) => UI_THEME_LABELS[t]),
    );
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  });

  it("applica il tema scelto", () => {
    const onThemeChange = vi.fn();
    render(<ThemeSwitcher theme="dark" onThemeChange={onThemeChange} />);
    open();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Zoro" }));
    expect(onThemeChange).toHaveBeenCalledWith("zoro");
  });
});
