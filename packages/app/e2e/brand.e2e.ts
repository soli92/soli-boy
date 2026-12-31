// TSK-048 — E2e smoke test brand: favicon, manifest, logo header (US-037/038/039).
// Verifica che gli artefatti brand introdotti da TSK-043, TSK-045 e TSK-046
// siano presenti e raggiungibili a runtime in Chromium.
// Engine: StubEngine (default, nessun parametro ?engine=real necessario).
import { expect, test } from "@playwright/test";
import { waitForAppBoot } from "./helpers/app-nav";

test("favicon dichiarata in head", async ({ page }) => {
  await page.goto("/");
  await waitForAppBoot(page);
  const faviconHref = await page.locator('link[rel="icon"]').first().getAttribute("href");
  expect(faviconHref).toBeTruthy();
});

test("manifest.webmanifest raggiungibile", async ({ page }) => {
  await page.goto("/");
  await waitForAppBoot(page);
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifestHref).toBeTruthy();
  // Verifica HTTP 200 e contenuto JSON del manifest.
  const resp = await page.request.get(manifestHref!);
  expect(resp.status()).toBe(200);
  const body = await resp.json();
  expect(body.name).toBe("Soli-boy");
  expect(body.icons?.length).toBeGreaterThanOrEqual(2);
});

test("logo Soli-boy visibile in ogni sezione", async ({ page }) => {
  await page.goto("/");
  await waitForAppBoot(page);
  // Il logo (TSK-046) vive nella shell, una volta sola: resta visibile cambiando sezione.
  const logo = page.getByAltText("Soli-boy");
  await expect(logo).toBeVisible();
  await page.getByRole("tab", { name: "Libreria" }).click();
  await expect(logo).toHaveCount(1);
  await expect(logo).toBeVisible();
});
