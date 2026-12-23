import { test, expect, type Page } from '@playwright/test';

async function serve(page: Page, environment: unknown) {
  await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.route('**/world/content.json', route => route.fulfill({ json: { format: 1, environment } }));
}
const root = (page: Page) => page.locator('html');

test('the published default time and mountains reach a rider who never chose', async ({ page }) => {
  await serve(page, { time: 'night', mountains: false });
  await page.goto('/');
  await expect(root(page)).toHaveAttribute('data-phase', 'night');
  await expect(page.locator('#toggle-mountains')).toHaveAttribute('aria-checked', 'false');
});

test("a rider's own choice wins over the published default", async ({ page }) => {
  await serve(page, { time: 'night', mountains: false });
  await page.addInitScript(() => { localStorage.setItem('runub-time', 'day'); localStorage.setItem('nudel-mountains', 'on'); });
  const read = page.waitForResponse('**/world/content.json');
  await page.goto('/');
  await read;
  await page.waitForTimeout(300);
  await expect(root(page)).toHaveAttribute('data-phase', 'day');
  await expect(page.locator('#toggle-mountains')).toHaveAttribute('aria-checked', 'true');
});
