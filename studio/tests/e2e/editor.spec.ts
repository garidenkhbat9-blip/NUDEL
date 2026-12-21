import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";

const FIXTURES = "tests/fixtures";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/?time=day");
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
});
test.afterEach(() => expect(errors, "no uncaught page errors").toEqual([]));

async function upload(page: Page, ...names: string[]) {
  await page.locator("#file-input").setInputFiles(names.map((n) => join(FIXTURES, n)));
}
const objectCount = (page: Page) => page.locator("#object-count");
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

async function placeTower(page: Page) {
  await upload(page, "test-tower.glb");
  const card = page.locator("#asset-list .asset-card", { hasText: "test tower" });
  await expect(card).toContainText("20 × 60 × 20 м");
  await card.getByRole("button", { name: "Газрын зурагт нэмэх" }).click();
  await expect(field(page, "Нэр")).toHaveValue("test tower");
}

async function objectScreenPoint(page: Page) {
  // The tower is placed at the view centre; its middle is 30 m up, i.e. slightly above the canvas centre.
  const box = (await page.locator("#map canvas").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 - 40 };
}

test("uploads a model, places it and keeps the edit after reload", async ({ page }) => {
  await placeTower(page);
  await expect(objectCount(page)).toHaveText("1");
  const altitude = field(page, "Газраас дээш (м)");
  await altitude.fill("150");
  await altitude.press("Enter");
  await expect(page.locator("#save-state")).toHaveText("Браузерт хадгалагдсан");
  await page.screenshot({ path: "test-results/editor-placed.png" });

  await page.reload();
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await expect(objectCount(page)).toHaveText("1");
  await page.getByRole("tab", { name: /Объектууд/ }).click();
  await page.getByRole("button", { name: "test tower" }).click();
  await expect(field(page, "Газраас дээш (м)")).toHaveValue("150");
});

test("explains files it cannot use", async ({ page }) => {
  await upload(page, "broken.glb");
  await expect(page.locator(".toast-error")).toContainText("уншиж чадсангүй");
  await page.locator("#file-input").setInputFiles({ name: "ship.fbx", mimeType: "application/octet-stream", buffer: Buffer.from("x") });
  await expect(page.locator(".toast-error").last()).toContainText("GLB");
  await expect(page.locator("#asset-list .asset-card")).toHaveCount(0);
});

test("does not store the same file twice", async ({ page }) => {
  await upload(page, "test-crate.glb");
  await expect(page.locator("#asset-list .asset-card")).toHaveCount(1);
  await upload(page, "test-crate.glb");
  await expect(page.locator(".toast").last()).toContainText("аль хэдийн");
  await expect(page.locator("#asset-list .asset-card")).toHaveCount(1);
});

test("selects by clicking the object on the map and drags it with one undo step", async ({ page }) => {
  await placeTower(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspector-empty")).toBeVisible();
  const p = await objectScreenPoint(page);
  await page.mouse.click(p.x, p.y);
  await expect(field(page, "Нэр")).toHaveValue("test tower");
  const lat0 = await field(page, "Өргөрөг (°)").inputValue();

  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 60, p.y + 60, { steps: 6 });
  await page.mouse.move(p.x + 120, p.y + 120, { steps: 6 });
  await page.mouse.up();
  await expect(field(page, "Өргөрөг (°)")).not.toHaveValue(lat0);

  await page.getByRole("button", { name: "Буцаах (Ctrl+Z)" }).click();
  await expect(field(page, "Өргөрөг (°)")).toHaveValue(lat0);
  // Undo restored the position only; the object is still placed.
  await expect(objectCount(page)).toHaveText("1");
});

test("edits from the keyboard: nudge, rotate, duplicate, delete with undo", async ({ page }) => {
  await placeTower(page);
  await page.locator("#viewport").focus();
  const lat0 = Number(await field(page, "Өргөрөг (°)").inputValue());
  await page.keyboard.press("Shift+ArrowUp");
  await expect.poll(async () => Number(await field(page, "Өргөрөг (°)").inputValue())).not.toBe(lat0);
  await page.keyboard.press("e");
  await expect(field(page, "Чиглэл (°)")).toHaveValue("15");
  await page.keyboard.press("Control+d");
  await expect(objectCount(page)).toHaveText("2");
  await expect(field(page, "Нэр")).toHaveValue("test tower 2");

  await page.keyboard.press("Delete");
  await expect(objectCount(page)).toHaveText("1");
  await page.getByRole("button", { name: "Буцаах", exact: true }).click();
  await expect(objectCount(page)).toHaveText("2");
});

test("does not delete objects while typing in a field", async ({ page }) => {
  await placeTower(page);
  const name = field(page, "Нэр");
  await name.fill("Портал");
  await name.press("Backspace");
  await name.press("Enter");
  await expect(objectCount(page)).toHaveText("1");
  await expect(name).toHaveValue("Порта");
});

test("sets the size in metres, with and without keeping proportions", async ({ page }) => {
  await placeTower(page);
  const height = field(page, "Өндөр (м)");
  await expect(height).toHaveValue("60");
  await height.fill("105");
  await height.press("Enter");
  await expect(field(page, "Өргөн (м)")).toHaveValue("35");
  await expect(page.locator(".field-note", { hasText: "Бодит хэмжээ" })).toContainText("35 × 105 × 35 м");

  await page.getByLabel(/Харьцааг хадгалах/).uncheck();
  await field(page, "Өргөн (м)").fill("10");
  await field(page, "Өргөн (м)").press("Enter");
  await expect(height).toHaveValue("105");
  await expect(page.locator(".field-note", { hasText: "Бодит хэмжээ" })).toContainText("тэнхлэгээр сунгасан");
});

test("drops an asset from the Library onto the map", async ({ page }) => {
  await upload(page, "test-crate.glb");
  const card = page.locator("#asset-list .asset-card", { hasText: "test crate" });
  await card.dragTo(page.locator("#viewport"), { targetPosition: { x: 300, y: 300 } });
  await expect(objectCount(page)).toHaveText("1");
  await expect(field(page, "Нэр")).toHaveValue("test crate");
});

test("deleting an asset asks first and removes its placements", async ({ page }) => {
  await placeTower(page);
  await page.getByRole("button", { name: "«test tower» asset устгах" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 объект мөн устна");
  await dialog.getByRole("button", { name: "Болих" }).click();
  await expect(page.locator("#asset-list .asset-card")).toHaveCount(1);

  await page.getByRole("button", { name: "«test tower» asset устгах" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Устгах" }).click();
  await expect(page.locator("#asset-list .asset-card")).toHaveCount(0);
  await expect(objectCount(page)).toHaveText("0");
  await expect(page.locator("#inspector-empty")).toBeVisible();
});

test("replace-building tool turns on and off, with Escape", async ({ page }) => {
  const tool = page.getByRole("button", { name: "Барилга солих" });
  await tool.click();
  await expect(tool).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#building-hint")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tool).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#building-hint")).toBeHidden();
});
