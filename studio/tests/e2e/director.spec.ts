import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const pageErrors: string[] = [];
test.beforeEach(({ page }) => { pageErrors.length = 0; page.on("pageerror", (e) => pageErrors.push(e.message)); });
test.afterEach(() => { expect(pageErrors, "no uncaught errors in the page").toEqual([]); });

const open = async (page: Page, query = "") => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto(`/${query}`);
  await expect(page.locator("#source-chip")).toHaveAttribute("data-kind", "ready", { timeout: 30_000 });
  await expect(page.locator("#publish-state")).not.toBeEmpty();
};
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("studio-content") ?? "null"));

test("a mission gets its points from the map and survives a reload", async ({ page }) => {
  await open(page, "?page=missions");
  await expect(page.locator("#library")).toBeHidden();
  await page.getByRole("button", { name: "Даалгавар нэмэх" }).click();
  await page.keyboard.type("Зайсан толгойд хүр");
  const map = (await page.locator("#map").boundingBox())!;
  await page.mouse.click(map.x + map.width * 0.4, map.y + map.height * 0.6);
  await page.mouse.click(map.x + map.width * 0.6, map.y + map.height * 0.5);
  await expect(page.locator(".route-pin")).toHaveCount(2);
  await page.getByLabel("Цэгүүдийг дарааллаар нь гүйх").check();
  await page.getByLabel("Шагнал").selectOption("ninja:0");
  await page.screenshot({ path: "test-results/missions.png" });
  // Delete on a point removes the point.
  await page.locator(".route-pin").first().focus();
  await page.keyboard.press("Delete");
  await expect(page.locator(".route-pin")).toHaveCount(1);
  const c = await stored(page);
  expect(c.missions[0]).toMatchObject({ name: "Зайсан толгойд хүр", kind: "visit", ordered: true, reward: { runner: "ninja", look: 0 } });
  await page.reload();
  await expect(page.locator(".entry-title")).toHaveText("Зайсан толгойд хүр");
  // Back in the editor the mission's points are gone from the map.
  await page.getByRole("link", { name: "World Editor" }).click();
  await expect(page.locator(".route-pin")).toHaveCount(0);
  await expect(page.locator("#library")).toBeVisible();
});

test("typing and then clicking elsewhere both work", async ({ page }) => {
  await open(page, "?page=events");
  await page.getByRole("button", { name: "Эвент нэмэх" }).click();
  await page.keyboard.type("Цагаан сар");
  await page.getByRole("button", { name: "×2", exact: true }).click();
  await page.getByLabel("Эхлэх").fill("2026-01-01T10:00");
  await page.getByLabel("Дуусах").fill("2025-12-31T10:00");
  await expect(page.locator(".detail > [role=status]")).toContainText("дуусах цаг нь эхлэхээсээ өмнө");
  await page.getByLabel("Дуусах").fill("2099-01-01T10:00");
  await page.locator(".detail .unit-field input").fill("20");
  await expect(page.locator(".master .chip")).toHaveText("Явагдаж байна");
  await page.screenshot({ path: "test-results/events.png" });
  expect((await stored(page)).events[0]).toMatchObject({ name: "Цагаан сар", kmBonus: 2, goalKm: 20, startsAt: Date.UTC(2026, 0, 1, 2) });
  await page.getByRole("button", { name: "Эвент устгах" }).click();
  await expect(page.locator(".master .entry")).toHaveCount(0);
  await page.getByRole("button", { name: "Буцаах", exact: true }).click();
  await expect(page.locator(".master .entry")).toHaveCount(1);
});

test("unlock kilometres can be typed and spread", async ({ page }) => {
  await open(page, "?page=rules");
  await expect(page.locator(".rule-row:not(.rule-header)")).toHaveCount(24);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/rules.png" });
  await page.getByLabel("Цагдаа: нээгдэх км").fill("12");
  await page.locator(".page-head h2").last().click();
  await expect(page.getByLabel("Цагдаа, «Замын цагдаа»: нээгдэх км")).toHaveValue("12");
  await page.getByLabel("Бүх дүр нээгдэх км").fill("300");
  await page.getByRole("button", { name: "Тараах" }).click();
  expect((await stored(page)).rules.khan[0]).toBe(300);
  await page.getByRole("button", { name: "Буцаах", exact: true }).click();
  expect((await stored(page)).rules.khan[0]).toBe(150);
});

test("environment shows its choice on the map and gives the editor's own back", async ({ page }) => {
  await open(page, "?time=day&page=environment");
  await page.locator("#page-environment").getByRole("button", { name: "Шөнө" }).click();
  await expect(page.locator("#env-key")).toHaveText("neon-night");
  await page.getByLabel(/3D уулс/).uncheck();
  await page.screenshot({ path: "test-results/environment.png" });
  await page.getByRole("link", { name: "World Editor" }).click();
  await expect(page.locator("#env-key")).toHaveText("neon-day");
  expect((await stored(page)).environment).toEqual({ time: "night", mountains: false });
});

test("preview is a phone-sized map and Esc leaves it", async ({ page }) => {
  await open(page, "?page=rules");
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole("button", { name: "Preview" }).click();
  const box = (await page.locator("#map canvas").boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([390, 844]);
  await page.screenshot({ path: "test-results/preview.png" });
  await page.keyboard.press("Escape");
  await expect(page.locator(".rule-list")).toBeVisible();
});

test("a backup file brings everything back into an empty browser", async ({ page, browser }) => {
  await open(page, "?page=missions");
  await page.getByRole("button", { name: "Даалгавар нэмэх" }).click();
  await page.keyboard.type("Нөөцөлсөн даалгавар");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "Анхаарах зүйл" })).toBeVisible();
  await page.screenshot({ path: "test-results/overview.png" });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Файлд нөөцлөх" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^nudel-studio-\d{4}-\d\d-\d\d\.nudel$/);
  const path = await download.path();
  expect(readFileSync(path).subarray(0, 8).toString()).toBe("NUDELBK1");

  const other = await (await browser.newContext()).newPage();
  await open(other, "?page=overview");
  await other.locator("#restore-file").setInputFiles({ name: "b.nudel", mimeType: "application/octet-stream", buffer: readFileSync(path) });
  await other.getByRole("button", { name: "Солиод сэргээх" }).click();
  // The page reloads with the restored work.
  await expect(other.locator(".entry-warn")).toContainText("Нөөцөлсөн даалгавар");
  expect((await stored(other)).missions).toHaveLength(1);
});

test("publish writes the content next to the world", async ({ page }) => {
  // A stand-in for the NUDEL folder: the browser's own private file system.
  await page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      const map = await root.getDirectoryHandle("map", { create: true });
      await map.getFileHandle("package.json", { create: true });
      await map.getDirectoryHandle("public", { create: true });
      return root;
    };
  });
  await open(page);
  await expect(page.locator("#publish-state")).toHaveText("Draft");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.locator("#confirm-dialog").getByRole("button", { name: "Publish" }).click();
  await page.getByRole("button", { name: "Хавтас сонгох" }).click();
  await expect(page.getByText("Publish бэлэн боллоо")).toBeVisible();
  const content = await page.evaluate(async () => {
    let dir = await navigator.storage.getDirectory();
    for (const name of ["map", "public", "world"]) dir = await dir.getDirectoryHandle(name);
    await dir.getFileHandle("world.json");
    return JSON.parse(await (await (await dir.getFileHandle("content.json")).getFile()).text());
  });
  expect(content).toMatchObject({ format: 1, missions: [], events: [], environment: { time: "auto", mountains: true } });
  expect(content.rules.urban[0]).toBe(0);
  await expect(page.locator("#publish-state")).toHaveText("Published");
});
