// TSK-027 — e2e emulazione REALE con WasmBoyEngine (?engine=real) su ROM libera GB.
// WasmBoy è ESM bundlato (no CDN/decompressione core) → eseguibile anche in CI.
// Si attiva se è presente la ROM libera dmg-acid2.gb (MIT) in public/test-roms/.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { gotoApp, uploadRom } from "./helpers/app-nav";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FREE_ROM = process.env.SOLIBOY_E2E_ROM ?? "dmg-acid2.gb";
const romPath = path.resolve(dir, "../public/test-roms", FREE_ROM);
const romTitle = FREE_ROM.replace(/\.[^.]+$/, "");

test.describe("emulazione reale (WasmBoyEngine, GB)", () => {
  test.skip(
    !existsSync(romPath) || !!process.env.CI,
    !existsSync(romPath)
      ? `ROM libera assente (${FREE_ROM}).`
      : "CI: coperto da emulation-emulatorjs-engine.e2e.ts",
  );

  test.describe.configure({ mode: "serial" });

  test("carica ROM GB libera → WasmBoy rende il canvas", async ({ page }) => {
    test.slow();
    await gotoApp(page, "/?engine=real");
    await uploadRom(page, romPath);
    await expect(page.getByText(romTitle)).toBeVisible();
    await page.getByText(romTitle).click();
    // La ROM scelta in Libreria parte da sola (US-053): "Avvia" può già essere sparito.
    await expect(page.locator(".sb-screen")).toHaveAttribute("data-state", "running", {
      timeout: 30_000,
    });
    // WasmBoyEngine crea un <canvas> nel viewport e avvia l'emulazione.
    await expect(page.locator(".sb-screen canvas")).toBeVisible({ timeout: 30_000 });
  });
});
