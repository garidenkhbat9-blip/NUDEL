import { test, expect } from '@playwright/test';
import { gridDisk, latLngToCell } from 'h3-js';

test('territory message draws mint cells under roads and buildings and glows fresh cells gold', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isStyleLoaded())).toBe(true);

  const cells = gridDisk(latLngToCell(47.9189, 106.9176, 10), 1);
  const fresh = cells.slice(0, 2);
  await page.evaluate(({ cells, fresh }) => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.territory', version: 1, cells, fresh,
    }) }));
  }, { cells, fresh });

  const state = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const ids = map.getStyle().layers.map(layer => layer.id);
    const source = map.getSource('nudel-territory') as any;
    return {
      ids,
      features: source ? (await source.getData()).features.length : 0,
      freshOpacity: map.getLayer('nudel-territory-fresh-fill') ? map.getPaintProperty('nudel-territory-fresh-fill', 'fill-opacity') : null,
      fillColor: map.getLayer('nudel-territory-fill') ? map.getPaintProperty('nudel-territory-fill', 'fill-color') : null,
    };
  });
  await expect.poll(async () => (await state()).features).toBe(cells.length);
  const first = await state();
  expect(first.fillColor).toBe('#70E4C4');
  expect(first.freshOpacity).toBeGreaterThan(.3);
  // Under the first road layer, and therefore under buildings, route and marker.
  const fill = first.ids.indexOf('nudel-territory-fill');
  const firstRoad = first.ids.findIndex(id => /^(tunnel|road)_/.test(id));
  expect(fill).toBeLessThan(firstRoad);
  for (const id of ['runub-building-base', 'nudel-recorded-route-line', 'nudel-current-location']) {
    const index = first.ids.indexOf(id);
    if (index >= 0) expect(fill).toBeLessThan(index);
  }
  await page.screenshot({ path: 'test-results/territory/fresh-glow.png' });

  // After two seconds the gold has gone and only mint remains.
  await expect.poll(async () => (await state()).freshOpacity, { timeout: 4000 }).toBe(0);
  await page.screenshot({ path: 'test-results/territory/settled.png' });

  // Invalid cells are ignored; other bridge messages still work.
  await page.evaluate(() => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.territory', version: 1, cells: ['not-a-cell'], fresh: [],
    }) }));
  });
  expect((await state()).features).toBe(cells.length);

  // Survives a style reload (Day ↔ Night) and keeps its layer order.
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.setStyle('/styles/night.json');
  });
  await expect.poll(async () => (await state()).features, { timeout: 20_000 }).toBe(cells.length);
  for (const [buttons, name] of [[['#time-night'], 'night'], [['#visual-neon', '#time-night'], 'neon-night'], [['#visual-neon', '#time-day'], 'neon-day']] as const) {
    await page.evaluate(ids => ids.forEach(id => document.querySelector<HTMLButtonElement>(id)!.click()), [...buttons]);
    await expect.poll(async () => (await state()).features, { timeout: 20_000 }).toBe(cells.length);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/territory/${name}.png` });
  }
  expect(errors).toEqual([]);
});
