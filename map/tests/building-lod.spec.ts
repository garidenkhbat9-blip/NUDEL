import { test, expect } from '@playwright/test';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { BUILDING_LOD, buildingDetailWeights, crownInRange, roofOpacityExpression } from '../src/buildings/building-lod';

test('crowns remain selected through the full distance fade including footprint extent', () => {
  const radius = 35;
  expect(crownInRange(BUILDING_LOD.distanceStart - 1, radius, false)).toBe(true);
  expect(crownInRange(BUILDING_LOD.distanceStart + radius + 1, radius, false)).toBe(false);
  // Previously this roof vanished at full opacity, before its fade had begun.
  expect(crownInRange(BUILDING_LOD.distanceStart + 1, radius, true)).toBe(true);
  expect(crownInRange(BUILDING_LOD.distanceEnd + radius - 1, radius, true)).toBe(true);
  expect(crownInRange(BUILDING_LOD.distanceEnd + radius + 1, radius, true)).toBe(false);
});

for (const neon of [false, true]) test(`detail fades are continuous, monotonic and stay on at extreme close zoom (neon=${neon})`, () => {
  const roof = createExpression(roofOpacityExpression(), 'opacity');
  expect(roof.result).toBe('success');
  if (roof.result !== 'success') return;
  let previous = buildingDetailWeights(13, neon);
  for (let zoom = 13.01; zoom <= 24; zoom += 0.01) {
    const weights = buildingDetailWeights(zoom, neon);
    for (const key of ['roof', 'windows', 'density'] as const) {
      expect(weights[key]).toBeGreaterThanOrEqual(previous[key]);
      expect(weights[key] - previous[key]).toBeLessThan(0.012);
    }
    expect(roof.value.evaluate({ zoom })).toBe(1);
    previous = weights;
  }
  expect(previous).toEqual({ roof: 1, windows: 1, density: 1 });
});

test('live crowns survive panning through the distance fade before retiring', async ({ page }, info) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled && (getBuildingStats()?.crowns ?? 0) > 0;
  }), { timeout: 60_000 }).toBe(true);
  const focus = await page.evaluate(async () => {
    const { getBuildingSelection } = await import('/src/main.ts');
    return getBuildingSelection().filter(item => item.crown && item.height >= 30 && item.height <= 60)[0];
  });
  expect(focus).toBeTruthy();
  await page.locator('#time-day').click();
  for (const distance of [0, 1000, 1200, 1300, 1700]) {
    const longitude = focus.center[0] + distance / (111320 * Math.cos(focus.center[1] * Math.PI / 180));
    await page.evaluate(async center => {
      const { map } = await import('/src/main.ts');
      map.easeTo({ center, zoom: 15.5, pitch: 45, bearing: 0, duration: 180 });
    }, [longitude, focus.center[1]]);
    await expect.poll(() => page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      return !map.isMoving() && map.areTilesLoaded() && getBuildingStats()?.settled;
    }), { timeout: 40_000 }).toBe(true);
    const state = await page.evaluate(async key => {
      const { map, getBuildingSelection } = await import('/src/main.ts');
      return { crown: !!getBuildingSelection().find(item => item.key === key)?.crown,
        base: map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length };
    }, focus.key);
    expect(state.crown, `crown at ${distance} metres`).toBe(distance < 1400);
    expect(state.base).toBeGreaterThan(0);
    if (distance === 1300) await page.screenshot({ path: info.outputPath('crown-through-fade.png') });
  }
});

test('details survive threshold sweeps and very close zoom with offscreen ground centers', async ({ page }, info) => {
  // Includes 26 live vector-tile camera moves and explicit WebGL screenshots.
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled && (getBuildingStats()?.crowns ?? 0) > 0;
  }), { timeout: 60_000 }).toBe(true);
  await page.locator('#visual-normal').click();
  const focus = await page.evaluate(async () => {
    const { getBuildingSelection } = await import('/src/main.ts');
    return getBuildingSelection().filter(item => item.crown && item.height >= 30 && item.height <= 60)
      .sort((a, b) => a.height - b.height)[0];
  });
  expect(focus).toBeTruthy();
  const center = [focus.center[0] - 0.00016, focus.center[1] + 0.00032];
  const samples: unknown[] = [];
  let offscreenRetained = 0;
  for (const phase of ['day', 'night']) {
    await page.locator(`#time-${phase}`).click();
    // Test both directions through the old hard cutoff and the full detail range.
    for (const zoom of [14, 14.8, 14.99, 15.01, 15.6, 16.4, 17.5, 18.5, 19.5, 20, 18.5, 15.01, 14.99]) {
      await page.evaluate(async options => {
        const { map } = await import('/src/main.ts');
        map.easeTo({ ...options, duration: 120, bearing: -25, pitch: options.zoom < 14.5 ? 35 : 60 });
      }, { zoom, center });
      await expect.poll(() => page.evaluate(async () => {
        const { map, getBuildingStats } = await import('/src/main.ts');
        return { moving: map.isMoving(), tiles: map.areTilesLoaded(), settled: getBuildingStats()?.settled };
      }), { timeout: 40_000 }).toEqual({ moving: false, tiles: true, settled: true });
      const sample = await page.evaluate(async key => {
        const { map, getBuildingStats, getBuildingSelection } = await import('/src/main.ts');
        const selection = getBuildingSelection();
        const chosen = selection.find(building => building.key === key);
        const screen = chosen && map.project(chosen.center);
        return {
          stats: getBuildingStats(), selected: !!chosen, crown: chosen?.crown,
          family: chosen?.family, dayFamily: chosen?.dayFamily,
          groundOffscreen: !!screen && (screen.x < -64 || screen.x > 1504 || screen.y < -64 || screen.y > 1064),
          baseVisible: map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length > 0,
        };
      }, focus.key);
      expect(sample.baseVisible).toBe(true);
      expect(sample.selected).toBe(true);
      expect(sample.crown).toBe(true);
      expect(sample.family).toBe(focus.family);
      expect(sample.dayFamily).toBe(focus.dayFamily);
      expect(sample.stats!.culledMeshes).toBe(0);
      expect(sample.stats!.drawCalls).toBeLessThanOrEqual(6);
      expect(Object.values(sample.stats!.tiers).reduce((sum, count) => sum + count, 0)).toBe(sample.stats!.detailed);
      if (zoom >= 17.5) expect(sample.stats!.weights).toEqual({ roof: 1, windows: 1, density: 1 });
      if (zoom >= 18.5 && sample.groundOffscreen) offscreenRetained++;
      samples.push({ phase, zoom, ...sample });
      console.log('LOD sample', phase, zoom, sample.stats!.detailed, sample.stats!.weights, sample.groundOffscreen);
      if ([14, 14.99, 15.01, 16.4, 18.5, 19.5, 20].includes(zoom)) {
        await page.screenshot({ path: info.outputPath(`${phase}-${zoom}.png`) });
      }
    }
  }
  expect(offscreenRetained).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await info.attach('lod-sweep', { body: JSON.stringify({ focus, samples, errors }, null, 2), contentType: 'application/json' });
  console.log('LOD sweep:', JSON.stringify({ focus, samples: samples.length, offscreenRetained, errors }));
});
