import { test, expect } from '@playwright/test';
import { ENVIRONMENT_THEMES } from '../src/environment-theme';

test('world themes stay synchronized through zoom, Auto, capture and style reload', async ({ page }, info) => {
  test.setTimeout(360_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || (message.type() === 'warning' && message.text().includes('not found'))) errors.push(message.text());
  });
  await page.clock.setFixedTime(new Date('2026-10-26T04:00:00Z')); // Noon in Ulaanbaatar.
  await page.goto('/');
  await expect(page.locator('#visual-normal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#time-auto')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled;
  }), { timeout: 90_000 }).toBe(true);
  const treeIds = ['runub-trees', 'runub-forest-trees'];
  await page.evaluate(async ids => {
    const { map } = await import('/src/main.ts');
    (window as any).worldSource = map.getSource('openmaptiles');
    (window as any).worldTrees = ids.map(id => map.getLayer(id));
  }, treeIds);
  for (const zoom of [14, 15, 16, 17]) {
    await page.evaluate(async zoom => {
      const { map } = await import('/src/main.ts');
      await new Promise<void>(resolve => {
        map.once('idle', () => resolve());
        map.jumpTo({ zoom, center: [106.9176, 47.9189], bearing: -15, pitch: 58 });
      });
    }, zoom);
    await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()?.settled), { timeout: 60_000 }).toBe(true);
    const before = await page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()!.updates);
    for (const visual of ['normal', 'neon']) {
      await page.locator(`#visual-${visual}`).click();
      for (const phase of ['day', 'night']) {
        await page.locator(`#time-${phase}`).click();
        await page.evaluate(async () => {
          const { map } = await import('/src/main.ts');
          await new Promise<void>(resolve => { map.once('idle', () => resolve()); map.triggerRepaint(); });
        });
        const result = await page.evaluate(async ({ visual, phase, treeIds }) => {
          const { map, getBuildingStats } = await import('/src/main.ts');
          const { ENVIRONMENT_THEMES } = await import('/src/environment-theme.ts');
          const { getRunUBTreeStats } = await import('/src/runub-trees.ts');
          const theme = ENVIRONMENT_THEMES[`${visual}-${phase}` as keyof typeof ENVIRONMENT_THEMES];
          const layers = map.getStyle().layers;
          const layerIndex = (id: string) => layers.findIndex(layer => layer.id === id);
          return {
            phase: document.documentElement.dataset.phase,
            visual: document.documentElement.dataset.visualMode,
            background: map.getPaintProperty('background', 'background-color'), expectedBackground: theme.ground.base,
            treeRefsStable: treeIds.every((id, i) => map.getLayer(id) === (window as any).worldTrees[i]),
            sourceStable: map.getSource('openmaptiles') === (window as any).worldSource,
            trees: getRunUBTreeStats(map),
            base: map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length,
            roofs: map.queryRenderedFeatures({ layers: ['runub-building-roof'] }).length,
            roofOpacity: map.getPaintProperty('runub-building-roof', 'fill-extrusion-opacity'),
            baseOpacity: map.getPaintProperty('runub-building-base', 'fill-extrusion-opacity'),
            legacyBuildingsHidden: map.getLayoutProperty('building-3d', 'visibility') === 'none',
            stats: getBuildingStats(), zoom: map.getZoom(),
          };
        }, { visual, phase, treeIds });
        expect(result.phase).toBe(phase); expect(result.visual).toBe(visual);
        expect(result.background).toBe(result.expectedBackground);
        expect(result.treeRefsStable && result.sourceStable).toBe(true);
        expect(result.base).toBeGreaterThan(0); expect(result.roofs).toBeGreaterThan(0);
        expect(result.roofOpacity).toBe(1); expect(result.baseOpacity).toBe(1);
        expect(result.legacyBuildingsHidden).toBe(true);
        expect(result.stats!.updates).toBe(before);
        expect(result.stats!.drawCalls).toBeLessThanOrEqual(3);
        expect(result.zoom).toBe(zoom);
        expect(result.trees).toHaveLength(2);
        await page.screenshot({ path: info.outputPath(`z${zoom}-${visual}-${phase}.png`) });
      }
    }
  }
  await page.locator('#time-auto').click();
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'day');
  await page.clock.setFixedTime(new Date('2026-10-26T14:00:00Z')); // 22:00 in Ulaanbaatar.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'night');
  await page.locator('#time-day').click();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'day');
  await page.locator('#visual-normal').click();

  const cameraBefore = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return [map.getCenter().toArray(), map.getZoom(), map.getPitch(), map.getBearing()];
  });
  // Deliberately load the opposite phase JSON; active controls must win.
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    await new Promise<void>(resolve => { map.once('style.load', () => resolve()); map.setStyle('/styles/night.json', { diff: false }); });
  });
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled && !!map.getLayer('runub-trees');
  }), { timeout: 90_000 }).toBe(true);
  const restored = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const ids = map.getStyle().layers.map(layer => layer.id);
    return { camera: [map.getCenter().toArray(), map.getZoom(), map.getPitch(), map.getBearing()],
      unique: new Set(ids).size === ids.length, background: map.getPaintProperty('background', 'background-color'),
      roofOpacity: map.getPaintProperty('runub-building-roof', 'fill-extrusion-opacity'),
      // Custom layers are intentionally omitted by MapLibre's JSON serializer.
      treeCount: ['runub-trees', 'runub-forest-trees'].filter(id => !!map.getLayer(id)).length };
  });
  expect(restored.camera).toEqual(cameraBefore); expect(restored.unique).toBe(true); expect(restored.treeCount).toBe(2);
  expect(restored.background).toBe(ENVIRONMENT_THEMES['normal-day'].ground.base);
  expect(restored.roofOpacity).toBe(1);
  await expect(page.locator('#time-day')).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('restored-day.png') });
  expect(errors).toEqual([]);
});
