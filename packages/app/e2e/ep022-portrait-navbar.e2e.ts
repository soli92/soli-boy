// EP-022 US-105 TSK-167 — e2e: verifica fix P0 mobile portrait navbar.
//
// Chiusura della US-105 con test e2e deterministici che asseriscono la correttezza
// del fix introdotto da TSK-166:
//   - ThemeSwitcher rimosso dall'header su mobile (hidden sm:block → display:none <640px)
//   - ThemeSwitcher aggiunto in Settings accordion "Tema" (block sm:hidden)
//   - CSS .sb-app-header con flex-wrap:nowrap su @media (max-width:639px)
//
// Assertions su viewport 390×844 (iPhone 14 Pro, proxy iOS Safari) per i temi
// cyberpunk e 90s-party:
//
//   1. Tablist e 4 tab (Play/Libreria/Impostazioni/Info & Privacy) visibili
//   2. Cliccabilità tab Play (era bloccata dall'overlay ThemeSwitcher pre-fix)
//   3. ThemeSwitcher ASSENTE dall'header su mobile (hidden sm:block)
//   4. ThemeSwitcher PRESENTE in Settings accordion "Tema" (block sm:hidden)
//   5. Tablist non collassato — larghezza adeguata post-fix (bounding-box assertion)
//      NB: il layout header è flex-row (logo e tabs affiancati), non column;
//          la verifica di "nessun overlay" è sulla larghezza del tablist, non su y.
//          Pre-fix: ThemeSwitcher (~198px, white-space:nowrap) comprimeva il nav a
//          ~8px; post-fix il nav prende l'intero spazio residuo (≥ 100px).
//
// Cfr. TSK-167, TSK-166, US-105, EP-022.

import { test, expect, type Page } from "@playwright/test";
import {
  dismissPrivacyBannerIfVisible,
  waitForAppBoot,
} from "./helpers/app-nav";

// ---------------------------------------------------------------------------
// Costanti
// ---------------------------------------------------------------------------

const MOBILE_PORTRAIT = { width: 390, height: 844 } as const;
const THEMES = ["cyberpunk", "90s-party"] as const;
type Theme = (typeof THEMES)[number];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Naviga, aspetta boot e dismette eventuale banner privacy. */
async function gotoApp(page: Page): Promise<void> {
  await page.goto("/?engine=stub");
  await waitForAppBoot(page);
  await dismissPrivacyBannerIfVisible(page);
}

/**
 * Imposta il tema su `<html data-theme>` senza reload.
 * Adeguato per asserzioni strutturali (classi Tailwind, visibilità, bounding-box)
 * dove la persistenza IDB non è necessaria.
 * Cfr. TSK-167 Technical Specs: `page.evaluate(() => document.documentElement.setAttribute('data-theme', tema))`.
 */
async function setTheme(page: Page, theme: Theme): Promise<void> {
  await page.evaluate(
    (t) => document.documentElement.setAttribute("data-theme", t),
    theme,
  );
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

test.describe("EP-022 US-105 — Mobile portrait navbar fix (TSK-167)", () => {
  test.use({ viewport: MOBILE_PORTRAIT });

  for (const theme of THEMES) {
    test.describe(`tema: ${theme}`, () => {
      // -----------------------------------------------------------------------
      // Assertion 1: Visibilità tablist e 4 tab
      // -----------------------------------------------------------------------
      test("1. tablist e tutti e 4 i tab visibili su 390×844", async ({
        page,
      }) => {
        await gotoApp(page);
        await setTheme(page, theme);

        const tablist = page.getByRole("tablist", { name: "Sezioni app" });
        await expect(
          tablist,
          'tablist[aria-label="Sezioni app"] deve essere visibile',
        ).toBeVisible();

        await expect(
          page.getByRole("tab", { name: "Play" }),
          'tab "Play" deve essere visibile',
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Libreria" }),
          'tab "Libreria" deve essere visibile',
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Impostazioni" }),
          'tab "Impostazioni" deve essere visibile',
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: /^Info/ }),
          'tab "Info" (o "Info & Privacy" su desktop) deve essere visibile',
        ).toBeVisible();
      });

      // -----------------------------------------------------------------------
      // Assertion 2: Cliccabilità tab Play
      // Regressione diretta del bug US-105: pre-fix il ThemeSwitcher nell'header
      // copriva la TabsList su mobile, rendendo impossibile il click sui tab.
      // -----------------------------------------------------------------------
      test("2. tab Play cliccabile da Libreria — regressione bug US-105", async ({
        page,
      }) => {
        await gotoApp(page);
        await setTheme(page, theme);

        // Naviga su Libreria
        await page.getByRole("tab", { name: "Libreria" }).click();
        await expect(
          page.getByTestId("panel-library"),
          "panel-library deve essere active dopo click su Libreria",
        ).toHaveAttribute("data-state", "active");

        // Torna su Play con un tocco reale: era impossibile prima del fix.
        await page.getByRole("tab", { name: "Play" }).click();
        await expect(
          page.getByTestId("panel-play"),
          "panel-play deve essere active dopo click su Play",
        ).toHaveAttribute("data-state", "active");
      });

      // -----------------------------------------------------------------------
      // Assertion 3: ThemeSwitcher nell'header anche su mobile, come sola icona.
      // I tab stanno nella barra in basso, quindi non può più coprirli (US-105).
      // -----------------------------------------------------------------------
      test("3. ThemeSwitcher visibile nell'header su mobile, senza coprire i tab", async ({
        page,
      }) => {
        await gotoApp(page);
        await setTheme(page, theme);

        const switcher = page.locator("header .theme-switcher");
        await expect(switcher).toBeVisible();
        const switcherBox = (await switcher.boundingBox())!;
        const tablistBox = (await page
          .getByRole("tablist", { name: "Sezioni app" })
          .boundingBox())!;
        expect(switcherBox.height).toBeGreaterThanOrEqual(44);
        expect(switcherBox.x + switcherBox.width).toBeLessThanOrEqual(390);
        expect(switcherBox.y + switcherBox.height).toBeLessThanOrEqual(tablistBox.y);
      });

      // -----------------------------------------------------------------------
      // Assertion 4: il tema si cambia davvero dal menu su mobile
      // -----------------------------------------------------------------------
      test("4. il menu tema applica la scelta su mobile", async ({ page }) => {
        await gotoApp(page);
        await page.getByRole("button", { name: /cambia tema/i }).click();
        await page.getByRole("menuitemradio", { name: "Zoro", exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "zoro");
      });

      // -----------------------------------------------------------------------
      // Assertion 5: Tablist non collassato — bounding-box assertion
      //
      // Pre-fix il ThemeSwitcher comprimeva il tablist a ~8px. Ora il tablist è la
      // barra in basso e occupa la larghezza del viewport.
      // -----------------------------------------------------------------------
      test("5. tablist non collassato — larghezza adeguata post-fix (bounding-box)", async ({
        page,
      }) => {
        await gotoApp(page);
        await setTheme(page, theme);

        const tablist = page.getByRole("tablist", { name: "Sezioni app" });
        const logoBox = await page.locator("header img.sb-logo").boundingBox();
        const tablistBox = await tablist.boundingBox();

        expect(logoBox, "logo deve essere nel DOM").not.toBeNull();
        expect(tablistBox, "tablist deve essere nel DOM").not.toBeNull();

        // Il nav deve avere larghezza adeguata per mostrare i 4 tab.
        // Pre-fix: ~8px (collassato). Post-fix: ≥ 100px.
        expect(
          tablistBox!.width,
          `tablist.width (${tablistBox!.width}px) deve essere > 100px: pre-fix era ~8px (collassato da ThemeSwitcher overflow)`,
        ).toBeGreaterThan(100);

        // Il tablist non deve sforare il viewport orizzontalmente.
        expect(
          tablistBox!.x + tablistBox!.width,
          `tablist right edge (${tablistBox!.x + tablistBox!.width}px) deve stare nel viewport (≤392px)`,
        ).toBeLessThanOrEqual(392); // 390 + 2px sub-pixel tolerance
      });
    });
  }
});
