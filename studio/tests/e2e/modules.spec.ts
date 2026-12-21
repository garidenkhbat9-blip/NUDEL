import { expect, test } from "@playwright/test";
import { join } from "node:path";

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && /Studio\] object/.test(m.text())) errors.push(m.text()); });
  // Count every AudioContext the page tries to create: the owner asked for no sound.
  await page.addInitScript(() => {
    const w = window as unknown as { __audioContexts: number; AudioContext: typeof AudioContext };
    w.__audioContexts = 0;
    const Original = w.AudioContext;
    w.AudioContext = class extends Original { constructor(...a: ConstructorParameters<typeof AudioContext>) { super(...a); w.__audioContexts++; } };
  });
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/?time=night");
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await page.getByRole("tab", { name: /Modules/ }).click();
});
test.afterEach(() => expect(errors, "no errors while building modules").toEqual([]));

test("all 17 modules place, measure themselves and animate without sound", async ({ page }) => {
  test.setTimeout(180_000);
  const cards = page.locator("#module-list .asset-card");
  await expect(cards).toHaveCount(17);
  for (let i = 0; i < 17; i++) {
    const card = cards.nth(i);
    const name = (await card.locator(".asset-name").textContent())!.trim();
    await card.getByRole("button", { name: "Газрын зурагт нэмэх" }).click();
    await expect(page.getByLabel("Нэр", { exact: true })).toHaveValue(name);
    // The real footprint arrives once the module's code has built its scene.
    await expect(page.locator(".field-note", { hasText: "Бодит хэмжээ:" })).toBeVisible({ timeout: 20_000 });
    const action = page.locator("#object-panel").getByRole("button", { name: /Үйлдэл эхлүүлэх|Портал үсрэлт/ });
    if (await action.count()) await action.click();
  }
  await expect(page.locator("#object-count")).toHaveText("17");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __audioContexts: number }).__audioContexts)).toBe(0);
  await page.getByRole("tab", { name: /Modules/ }).click();
  await page.screenshot({ path: "test-results/modules-placed.png" });
});

test("module settings are saved with the placement", async ({ page }) => {
  await page.locator("#module-list .asset-card").filter({ has: page.locator(".asset-name", { hasText: /^Суперкар$/ }) })
    .getByRole("button", { name: "Газрын зурагт нэмэх" }).click();
  await page.getByLabel("Өнгө").selectOption({ label: "Rosso Corsa" });
  await page.getByLabel("Орчин").selectOption({ label: "Шөнө" });
  await expect(page.locator("#save-state")).toHaveText("Браузерт хадгалагдсан");
  await page.reload();
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await page.getByRole("tab", { name: /Объектууд/ }).click();
  await page.getByRole("button", { name: "Суперкар", exact: true }).click();
  await expect(page.getByLabel("Өнгө")).toHaveValue("2");
  await expect(page.getByLabel("Орчин")).toHaveValue("night");
});

async function placeModule(page: import("@playwright/test").Page, name: RegExp) {
  await page.locator("#module-list .asset-card").filter({ has: page.locator(".asset-name", { hasText: name }) })
    .getByRole("button", { name: "Газрын зурагт нэмэх" }).click();
  await expect(page.locator(".field-note", { hasText: "Бодит хэмжээ:" })).toBeVisible({ timeout: 20_000 });
}

test("tram stations: edit, keep at least 3 for a loop, add on the map, reset", async ({ page }) => {
  await placeModule(page, /Агаарын Трамвай/);
  const panel = page.locator("#object-panel");
  await expect(panel.locator(".route-row")).toHaveCount(6);
  await panel.getByRole("button", { name: "Маршрут засах" }).click();
  await expect(page.locator(".route-pin")).toHaveCount(6);

  for (let i = 0; i < 3; i++) await panel.getByRole("button", { name: "Буудал 1-ийг устгах" }).click();
  await expect(panel.locator(".route-row")).toHaveCount(3);
  await expect(panel.getByRole("button", { name: "Буудал 1-ийг устгах" })).toBeDisabled();
  await expect(panel).toContainText("дор хаяж 3 буудал");

  const box = (await page.locator("#map canvas").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.75);
  await expect(panel.locator(".route-row")).toHaveCount(4);
  await expect(page.getByLabel("Нэр", { exact: true })).toHaveValue(/Трамвай/); // still selected

  await panel.getByLabel("Буудал 2: өндөр (м)").fill("40");
  await panel.getByLabel("Буудал 2: өндөр (м)").press("Enter");
  await expect(panel.getByLabel("Буудал 2: өндөр (м)")).toHaveValue("40");

  await panel.getByRole("button", { name: "Анхны маршрут" }).click();
  await expect(panel.locator(".route-row")).toHaveCount(6);
  await page.waitForTimeout(800); // rebuilt scenes must not throw
});

test("ship flight ends at its hover point; Delete on a route point removes the point, not the ship", async ({ page }) => {
  await placeModule(page, /Харь Гаригийн Хөлөг/);
  const panel = page.locator("#object-panel");
  await expect(panel.locator(".route-row")).toHaveCount(4);
  await expect(panel.locator(".route-row").last()).toContainText("Зогсож хөвөх цэг");
  await panel.getByRole("button", { name: "Маршрут засах" }).click();
  await page.locator(".route-pin").nth(1).focus();
  await page.keyboard.press("Delete");
  await expect(panel.locator(".route-row")).toHaveCount(3);
  await expect(page.locator("#object-count")).toHaveText("1");
});
