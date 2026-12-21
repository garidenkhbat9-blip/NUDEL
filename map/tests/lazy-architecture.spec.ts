import { test, expect } from '@playwright/test';

const layers = (page: import('@playwright/test').Page) => page.evaluate(async () => {
  const { map } = await import('/src/main.ts' /* @vite-ignore */);
  return { base: !!map.getLayer('runub-building-base'), architecture: !!map.getLayer('runub-architecture') };
});
const architectureRequested = (page: import('@playwright/test').Page) => page.evaluate(() =>
  performance.getEntriesByType('resource').some(entry => entry.name.includes('building-architecture')));

test('facade layer loads after the first idle; plain buildings show before it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  // The loading message hides on the map's 'load' event: note when, and whether facades were there.
  await page.addInitScript(() => {
    const watch = () => {
      const status = document.querySelector<HTMLElement>('#status');
      if (!status) { requestAnimationFrame(watch); return; }
      new MutationObserver((_, observer) => {
        if (status.style.display !== 'none') return;
        (window as any).__loadAt = performance.now();
        observer.disconnect();
      }).observe(status, { attributes: true, attributeFilter: ['style'] });
    };
    requestAnimationFrame(watch);
  });
  await page.goto('/');
  await expect.poll(async () => (await layers(page)).base, { timeout: 30_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__loadAt ?? null), { timeout: 60_000 }).not.toBeNull();
  await expect.poll(async () => (await layers(page)).architecture, { timeout: 60_000 }).toBe(true);
  // The facade code was fetched only after the map's 'load'.
  const timing = await page.evaluate(() => ({
    loadAt: (window as any).__loadAt as number,
    fetchedAt: performance.getEntriesByType('resource').find(entry => entry.name.includes('building-architecture'))!.startTime,
  }));
  expect(timing.fetchedAt).toBeGreaterThan(timing.loadAt);
  expect(errors).toEqual([]);
});

test('with 3D off the facade code is not fetched until 3D is switched on', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Switch 3D off as soon as the switch exists, long before the map's first idle.
  await page.addInitScript(() => {
    const off = () => {
      const toggle = document.querySelector<HTMLButtonElement>('#toggle3d');
      if (!toggle) { requestAnimationFrame(off); return; }
      if (toggle.getAttribute('aria-checked') === 'true') toggle.click();
    };
    requestAnimationFrame(off);
  });
  await page.goto('/');
  await expect.poll(() => page.locator('#toggle3d').getAttribute('aria-checked')).toBe('false');
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts' /* @vite-ignore */);
    await new Promise(resolve => map.once('idle', resolve));
  });
  await page.waitForTimeout(500);
  expect(await architectureRequested(page)).toBe(false);
  expect((await layers(page)).architecture).toBe(false);
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('#toggle3d')!.click());
  await expect.poll(async () => (await layers(page)).architecture, { timeout: 60_000 }).toBe(true);
});
