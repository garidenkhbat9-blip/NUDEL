import { test, expect, type Page } from '@playwright/test';

const send = (page: Page, message: object) => page.evaluate(data => {
  document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
}, message);

test('mission points from the app are shown, replaced and cleared; bad ones are ignored', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.addInitScript(() => { (window as any).ReactNativeWebView = { postMessage: () => {} }; });
  await page.goto('/');
  const flags = page.locator('.mission-point');
  await expect(page.locator('#map canvas')).toBeVisible();
  await send(page, { type: 'nudel.missions', version: 1, points: [{ lng: 106.917, lat: 47.919, label: '1', done: false }, { lng: 106.92, lat: 47.92, label: '2', done: true }] });
  await expect(flags).toHaveText(['1', '✓']);
  await send(page, { type: 'nudel.missions', version: 1, points: [{ lng: 999, lat: 0 }] });
  await expect(flags).toHaveCount(2);
  await send(page, { type: 'nudel.missions', version: 1, points: [] });
  await expect(flags).toHaveCount(0);
});
