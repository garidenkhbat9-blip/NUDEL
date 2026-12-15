import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

test('record building identities, isolation combinations and tree sources', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?diagnostics=1');
  await expect.poll(() => page.evaluate(() => !!(window as any).runubDiagnostics)).toBe(true);
  const settle = async () => expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return !map.isMoving() && map.areTilesLoaded() && getBuildingStats()?.settled;
  }), { timeout: 90_000 }).toBe(true);
  await settle();
  await page.locator('#time-day').click();
  await page.locator('#visual-normal').click();
  const identities: unknown[] = [];
  for (const zoom of [14, 15, 16, 17, 16, 15, 14]) {
    await page.evaluate(async zoom => {
      const { map } = await import('/src/main.ts');
      map.jumpTo({ center: [106.9176, 47.9189], zoom, pitch: 58, bearing: -15 });
    }, zoom);
    await settle();
    const sample = await page.evaluate(async () => {
      const { map, getBuildingStats, getBuildingSelection } = await import('/src/main.ts');
      const { materialIndex, buildingSeed } = await import('/src/buildings/building-style.ts');
      const { facadeRing } = await import('/src/buildings/building-geometry.ts');
      const features = map.queryRenderedFeatures({ layers: ['runub-building-base'] });
      return { zoom: map.getZoom(), stats: getBuildingStats(), selected: getBuildingSelection(),
        projection: map.getProjection(), layers: map.getStyle().layers.filter(l => /building/.test(l.id)),
        features: features.map(f => ({ id: f.id, properties: f.properties, geometry: f.geometry,
          seed: buildingSeed(f.properties, f.id),
          families: ['normal-day', 'normal-night', 'neon-day', 'neon-night'].map(k => materialIndex(f.properties, f.id, k as any)),
          walls: f.geometry.type === 'Polygon' ? f.geometry.coordinates.map(r => [r.length, facadeRing(r).length]) : [] })) };
    });
    identities.push(sample);
    await page.screenshot({ path: info.outputPath(`normal-day-z${zoom}-${identities.length}.png`) });
  }
  await page.evaluate(async () => (await import('/src/main.ts')).map.jumpTo({ zoom: 16 }));
  await settle();
  for (const [name, state] of [
    ['base-only', { base: true, enhancements: false, roofs: false, windows: false }],
    ['base-roofs', { base: true, enhancements: false, roofs: true, windows: false }],
    ['base-windows', { base: true, enhancements: true, roofs: false, windows: true }],
    ['enhancements-only', { base: false, enhancements: true, roofs: true, windows: true }],
    ['all-buildings', { base: true, enhancements: true, roofs: true, windows: true }],
  ] as const) {
    await page.evaluate(state => (window as any).runubDiagnostics.set(state), state);
    await page.evaluate(async () => {
      const { map } = await import('/src/main.ts');
      await new Promise<void>(r => { map.once('idle', () => r()); map.triggerRepaint(); });
    });
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  await page.evaluate(async () => (await import('/src/main.ts')).map.jumpTo({ center: [107.000, 47.9105], zoom: 17, pitch: 50, bearing: -15 }));
  await settle();
  const treeSamples: unknown[] = [];
  for (const source of ['all', 'osm', 'generated', 'scatter', 'none', 'all']) {
    await page.evaluate(async source => { await (window as any).runubDiagnostics.treeSource(source); }, source);
    await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.areTilesLoaded())).toBe(true);
    // Source feeds are deliberately debounced; wait for their statistics to settle.
    await page.waitForTimeout(800);
    treeSamples.push(await page.evaluate(async source => {
      const { map } = await import('/src/main.ts');
      const { getRunUBTreeStats } = await import('/src/runub-trees.ts');
      return { source, stats: getRunUBTreeStats(map), layers: map.getStyle().layers.map(l => l.id).filter(id => /tree|forest/.test(id)) };
    }, source));
    await page.screenshot({ path: info.outputPath(`garden-${source}.png`) });
  }
  await writeFile(info.outputPath('audit.json'), JSON.stringify({ identities, treeSamples, errors }, null, 2));
  expect(errors).toEqual([]);
});

test('baseline startup, source costs and orbit performance', async ({ page }, info) => {
  test.setTimeout(360_000);
  await page.addInitScript(() => {
    (window as any).longTasks = [];
    new PerformanceObserver(list => (window as any).longTasks.push(...list.getEntries().map(e => ({ start: e.startTime, duration: e.duration })))).observe({ type: 'longtask', buffered: true });
  });
  const runs: unknown[] = [];
  const cdp = await page.context().newCDPSession(page);
  for (const throttle of [1, 1, 4]) {
    await cdp.send('Network.clearBrowserCache');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.goto('/');
    const startup = await page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      let firstMap = 0, city = 0;
      return await new Promise(resolve => {
        const sample = () => {
          if (!firstMap && map.isStyleLoaded() && map.queryRenderedFeatures().length) firstMap = performance.now();
          if (!city && map.getLayer('runub-building-base') && map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length) city = performance.now();
          if (city && map.areTilesLoaded() && getBuildingStats()?.settled) {
            map.off('render', sample);
            resolve({ firstMap, city, details: performance.now(), stats: getBuildingStats(),
              heap: (performance as any).memory?.usedJSHeapSize, longTasks: (window as any).longTasks,
              resources: performance.getEntriesByType('resource').map((r: any) => ({ name: r.name, start: r.startTime, duration: r.duration, bytes: r.transferSize, decoded: r.decodedBodySize })) });
          }
        };
        map.on('render', sample); sample();
      });
    });
    const movement = await page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      const { getRunUBTreeStats } = await import('/src/runub-trees.ts');
      map.easeTo({ zoom: 15, bearing: 35, center: [106.922, 47.917], duration: 2400 });
      const gaps = await new Promise<number[]>(resolve => {
        let last = 0; const frames: number[] = [];
        const tick = (now: number) => { if (last) frames.push(now - last); last = now;
          if (map.isMoving()) requestAnimationFrame(tick); else resolve(frames); };
        requestAnimationFrame(tick);
      });
      gaps.sort((a, b) => a - b);
      return { frames: gaps.length, median: gaps[Math.floor(gaps.length / 2)], p95: gaps[Math.floor(gaps.length * .95)],
        heap: (performance as any).memory?.usedJSHeapSize, buildings: getBuildingStats(), trees: getRunUBTreeStats(map) };
    });
    runs.push({ throttle, startup, movement });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await writeFile(info.outputPath('performance.json'), JSON.stringify(runs, null, 2));
  console.log('Performance audit:', JSON.stringify(runs.map((r: any) => ({ throttle: r.throttle, startup: { firstMap: r.startup.firstMap, city: r.startup.city, details: r.startup.details, heap: r.startup.heap, longTasks: r.startup.longTasks.length }, movement: r.movement }))));
});
