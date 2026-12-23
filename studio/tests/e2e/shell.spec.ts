import { expect, test, type Page } from "@playwright/test";

// The Studio's server serves the map's own files from ../map/public; tile hosts are not reachable here.
export const pageErrors: string[] = [];
test.beforeEach(({ page }) => { pageErrors.length = 0; page.on("pageerror", (e) => pageErrors.push(e.message)); });
test.afterEach(() => { expect(pageErrors, "no uncaught errors in the page").toEqual([]); });

export async function serveNudelMap(page: Page, { styleStatus = 200 }: { styleStatus?: number } = {}) {
  const state = { styleStatus };
  await page.route("**/styles/*.json", (route) => state.styleStatus !== 200
    ? route.fulfill({ status: state.styleStatus, body: "down" })
    : route.continue());
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  return state;
}

test("shows the live map source once the NUDEL style loads", async ({ page }) => {
  await serveNudelMap(page);
  await page.goto("/");
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await expect(page.locator("#source-text")).toHaveText("Шууд · NUDEL газрын зураг");
  await expect(page.locator("#cam-zoom")).not.toHaveText("—");
  // The map fills the viewport (MapLibre's CSS once collapsed it to 0 px).
  const map = await page.locator("#map").boundingBox();
  const viewport = await page.locator("#viewport").boundingBox();
  expect(map!.height).toBeGreaterThan(viewport!.height - 2);
  expect(map!.width).toBeGreaterThan(viewport!.width - 2);
  await page.screenshot({ path: "test-results/world-editor.png" });
});

test("explains a failed connection and offers retry", async ({ page }) => {
  await serveNudelMap(page, { styleStatus: 503 });
  await page.goto("/");
  await expect(page.locator("#map-state-title")).toHaveText("Газрын зургийг ачаалж чадсангүй", { timeout: 30_000 });
  const retry = page.getByRole("button", { name: "Дахин оролдох" });
  await expect(retry).toBeVisible();
  await page.screenshot({ path: "test-results/world-editor-error.png" });
});

test("recovers when retry is pressed after the connection returns", async ({ page }) => {
  const server = await serveNudelMap(page, { styleStatus: 503 });
  await page.goto("/");
  await page.getByRole("button", { name: "Шөнө" }).click(); // a choice made while broken must not crash
  const retry = page.getByRole("button", { name: "Дахин оролдох" });
  await expect(retry).toBeVisible({ timeout: 30_000 });
  server.styleStatus = 200;
  await retry.click();
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await expect(retry).toBeHidden();
});

test("is usable from the keyboard", async ({ page }) => {
  await serveNudelMap(page);
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Газрын зураг руу шилжих" })).toBeFocused();
  for (const name of ["Томруулах", "Жижигрүүлэх", "Хойд зүг рүү эргүүлэх", "Анхны харагдац руу буцах"]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  const night = page.getByRole("button", { name: "Шөнө" });
  await night.focus();
  await page.keyboard.press("Enter");
  await expect(night).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#env-key")).toHaveText("neon-night");
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeEnabled();
});

test("stacks the inspector under the map on narrow screens", async ({ page }) => {
  await serveNudelMap(page);
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto("/");
  const map = await page.locator("#viewport").boundingBox();
  const inspector = await page.locator(".inspector:not(.side-panel)").boundingBox();
  expect(inspector!.y).toBeGreaterThanOrEqual(map!.y + map!.height - 1);
  await page.screenshot({ path: "test-results/world-editor-narrow.png", fullPage: true });
});

test("keeps the chosen time in the address", async ({ page }) => {
  await serveNudelMap(page);
  await page.goto("/?time=night");
  await expect(page.getByRole("button", { name: "Шөнө" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#env-key")).toHaveText("neon-night");
  await page.getByRole("button", { name: "Авто" }).click();
  await expect(page).not.toHaveURL(/time=/);
});
