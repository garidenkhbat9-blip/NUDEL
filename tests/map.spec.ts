import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BUILDING_LOD } from '../src/buildings/building-lod';

async function paintSettled(page: Page) {
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    await new Promise<void>(resolve => {
      map.once('idle', () => resolve());
      map.triggerRepaint();
    });
  });
}

test('failed optional crowns preserve all visible facades and native roof styling', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // Inject an actual geometry exception into the optional crown builder, after
  // Vite transpiles it. This exercises the production failure path end to end.
  let injected = false;
  await page.route('**/src/buildings/building-architecture.ts*', async route => {
    const response = await route.fetch();
    const source = await response.text();
    const target = 'const shape = polygonShape(polygon, origin);';
    injected = source.includes(target);
    await route.fulfill({ response, body: source.replace(target,
      'throw new Error("Simulated crown geometry failure");\n' + target) });
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    const stats = getBuildingStats();
    return map.areTilesLoaded() && stats?.settled && stats.crownFallback > 0;
  }), { timeout: 60_000 }).toBe(true);
  expect(injected).toBe(true);
  const coverage = await page.evaluate(async () => {
    const { map, getBuildingStats, getBuildingSelection } = await import('/src/main.ts');
    const { coordinateKey } = await import('/src/buildings/building-architecture.ts');
    const selection = new Set(getBuildingSelection().map(item => item.key));
    return {
      missing: map.queryRenderedFeatures({ layers: ['runub-building-base'] })
        .filter(feature => !selection.has(coordinateKey(feature))).length,
      caps: map.queryRenderedFeatures({ layers: ['runub-building-roof'] }).length,
      stats: getBuildingStats(),
    };
  });
  expect(coverage.missing).toBe(0);
  expect(coverage.caps).toBeGreaterThan(0);
  expect(coverage.stats!.fallback).toBe(0);
  expect(coverage.stats!.crowns).toBe(0);
  expect(coverage.stats!.drawCalls).toBe(1);
  for (const tier of ['low', 'mid', 'high'] as const) expect(coverage.stats!.tiers[tier]).toBeGreaterThan(0);
  await page.locator('#time-night').click();
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('windows-with-failed-crowns.png') });
  expect(errors).toEqual([]);
  console.log('Crown failure coverage:', JSON.stringify(coverage));
});

test('buildings survive camera changes, theme changes, and enhancement removal', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return !!map.getLayer('runub-building-base') && map.areTilesLoaded()
      && map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length > 10;
  }), { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#visual-normal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#time-auto')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    (window as any).originalSource = map.getSource('openmaptiles');
    (window as any).originalTrees = map.getLayer('runub-trees');
  });
  await expect.poll(() => page.evaluate(async () => {
    const { getBuildingStats } = await import('/src/main.ts');
    const stats = getBuildingStats();
    return (stats?.detailed ?? 0) > 10 && stats?.settled;
  }), { timeout: 10_000 }).toBe(true);
  const initial = await page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()!);
  for (const style of ['normal', 'neon']) {
    await page.locator(`#visual-${style}`).click();
    for (const time of ['day', 'night', 'auto']) {
      await page.locator(`#time-${time}`).click();
      await expect(page.locator(`#time-${time}`)).toHaveAttribute('aria-pressed', 'true');
      const result = await page.evaluate(async () => {
        const { map, getBuildingStats } = await import('/src/main.ts');
        return {
          count: map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length,
          sourceStable: (window as any).originalSource === map.getSource('openmaptiles'),
          treesStable: (window as any).originalTrees === map.getLayer('runub-trees'),
          opacity: map.getPaintProperty('runub-building-base', 'fill-extrusion-opacity'),
          roofOpacity: map.getPaintProperty('runub-building-roof', 'fill-extrusion-opacity'),
          roofBase: JSON.stringify(map.getPaintProperty('runub-building-roof', 'fill-extrusion-base')),
          roofColor: JSON.stringify(map.getPaintProperty('runub-building-roof', 'fill-extrusion-color')),
          bodyColor: JSON.stringify(map.getPaintProperty('runub-building-base', 'fill-extrusion-color')),
          height: JSON.stringify(map.getPaintProperty('runub-building-base', 'fill-extrusion-height')),
          stats: getBuildingStats(),
        };
      });
      expect(result.count).toBeGreaterThan(10);
      expect(result.sourceStable).toBe(true);
      expect(result.treesStable).toBe(true);
      expect(result.opacity).toBe(1);
      expect(result.roofOpacity).toBe(1);
      expect(result.roofBase).toBe(result.height);
      expect(result.roofColor).not.toBe(result.bodyColor);
      expect(result.height).not.toContain('feature-state');
      expect(result.stats!.drawCalls).toBeLessThanOrEqual(6);
      expect(result.stats!.facadeWalls).toBeGreaterThan(0);
      expect(result.stats!.crowns).toBeLessThanOrEqual(32);
      expect(result.stats!.updates).toBe(initial.updates);
      expect(result.stats!.detailed).toBe(initial.detailed);
      if (time !== 'auto') {
        await paintSettled(page);
        await page.screenshot({ path: info.outputPath(`${style}-${time}.png`) });
      }
    }
  }
  const counts: number[] = [];
  const coverage = await page.evaluate(async () => {
    const { map, getBuildingSelection, getBuildingStats } = await import('/src/main.ts');
    const { coordinateKey } = await import('/src/buildings/building-architecture.ts');
    const { buildingTier } = await import('/src/buildings/building-style.ts');
    const selected = new Set(getBuildingSelection().map(building => building.key));
    const visible = map.queryRenderedFeatures({ layers: ['runub-building-base'] });
    return {
      missing: visible.filter(feature => !selected.has(coordinateKey(feature)))
        .map(feature => ({ id: feature.id, tier: buildingTier(feature.properties) })),
      stats: getBuildingStats(),
    };
  });
  expect(coverage.missing).toEqual([]);
  expect(coverage.stats!.tiers.low).toBeGreaterThan(0);
  expect(coverage.stats!.tiers.mid).toBeGreaterThan(0);
  expect(coverage.stats!.tiers.high).toBeGreaterThan(0);
  expect(coverage.stats!.fallback).toBe(0);
  console.log('All-building coverage:', JSON.stringify(coverage));
  // Compare orbit frame cadence with and without the facade/crown pass. This is
  // a local browser observation, not a physical-mobile FPS guarantee.
  const frameCadence = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const bearing = map.getBearing();
    const sample = async (visible: boolean, target: number) => {
      map.setLayoutProperty('runub-architecture', 'visibility', visible ? 'visible' : 'none');
      map.easeTo({ bearing: target, duration: 1200 });
      const gaps = await new Promise<number[]>(resolve => {
        const deltas: number[] = []; let last = 0;
        const frame = (time: number) => {
          if (last) deltas.push(time - last);
          last = time;
          if (map.isMoving()) requestAnimationFrame(frame); else resolve(deltas);
        };
        requestAnimationFrame(frame);
      });
      gaps.sort((a, b) => a - b);
      return { frames: gaps.length, medianMs: gaps[Math.floor(gaps.length / 2)], p95Ms: gaps[Math.floor(gaps.length * 0.95)] };
    };
    const baseline = await sample(false, bearing + 15);
    const styled = await sample(true, bearing);
    return { baseline, styled };
  });
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()?.settled)).toBe(true);
  console.log('Orbit frame cadence:', JSON.stringify(frameCadence));
  await info.attach('frame-cadence', { body: JSON.stringify(frameCadence), contentType: 'application/json' });
  const preparations: unknown[] = [initial];
  for (const [zoom, bearing, pitch, longitude] of [
    [14, 0, 35, 106.9176], [15.5, 80, 60, 106.922],
    [17.5, -90, 70, 106.915], [16, -15, 58, 106.9176],
  ]) {
    await page.evaluate(async options => {
      const { map } = await import('/src/main.ts');
      map.easeTo({ ...options, duration: 350 });
    }, { zoom, bearing, pitch, center: [longitude, 47.9189] });
    await expect.poll(() => page.evaluate(async () => {
      const { map } = await import('/src/main.ts');
      return !map.isMoving() && map.areTilesLoaded();
    }), { timeout: 30_000 }).toBe(true);
    const count = await page.evaluate(async () => {
      const { map } = await import('/src/main.ts');
      return map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length;
    });
    counts.push(count);
    expect(count).toBeGreaterThan(0);
    await paintSettled(page);
    await page.screenshot({ path: info.outputPath(`zoom-${zoom}.png`) });
    const lod = await page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()!.lod);
    expect(lod).toBe(zoom <= BUILDING_LOD.roofStart ? 'base' : zoom < BUILDING_LOD.detailFull ? 'fading' : 'full');
    if (zoom < 15) {
      for (const style of ['normal', 'neon']) {
        await page.locator(`#visual-${style}`).click();
        for (const time of ['day', 'night']) {
          await page.locator(`#time-${time}`).click();
          await paintSettled(page);
          const visible = await page.evaluate(async () => {
            const { map } = await import('/src/main.ts');
            return map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length;
          });
          expect(visible).toBeGreaterThan(0);
          await page.screenshot({ path: info.outputPath(`far-${style}-${time}.png`) });
        }
      }
    }
    if (zoom >= 15) {
      await expect.poll(() => page.evaluate(async () => {
        const stats = (await import('/src/main.ts')).getBuildingStats();
        return !!stats && stats.detailed > 0 && stats.settled;
      }), { timeout: 5000 }).toBe(true);
      preparations.push(await page.evaluate(async () => (await import('/src/main.ts')).getBuildingStats()));
    }
  }
  // Revisit the same view after other zooms: geometry must come from the cache.
  await expect.poll(() => page.evaluate(async () => {
    const stats = (await import('/src/main.ts')).getBuildingStats();
    return !!stats && stats.settled && stats.cacheHits > 0;
  })).toBe(true);
  // A settled view must not continually query/rebuild itself after repainting.
  const idleUpdates = await page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    const before = getBuildingStats()!.updates;
    for (let i = 0; i < 20; i++) {
      map.triggerRepaint();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    return [before, getBuildingStats()!.updates];
  });
  expect(idleUpdates[1]).toBe(idleUpdates[0]);

  await page.setViewportSize({ width: 600, height: 900 });
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    const stats = getBuildingStats();
    return map.areTilesLoaded() && !!stats && stats.settled && stats.detailed > 0 && stats.crowns <= 16;
  }), { timeout: 10_000 }).toBe(true);
  await page.screenshot({ path: info.outputPath('mobile-night.png') });
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Inspect crown proportions at street-block scale, after the new tiles render.
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ zoom: 17.5, center: [106.921, 47.9167], bearing: -25, pitch: 60 });
  });
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled && (getBuildingStats()?.detailed ?? 0) > 0;
  }), { timeout: 30_000 }).toBe(true);
  await page.locator('#time-night').click();
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('crown-night.png') });
  await page.locator('#time-day').click();
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('crown-day.png') });
  await page.locator('#visual-normal').click();
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('close-normal-day.png') });
  await page.locator('#time-night').click();
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('close-normal-night.png') });
  await page.locator('#toggle3d').click();
  expect(await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return map.getLayoutProperty('runub-building-base', 'visibility');
  })).toBe('none');
  await page.locator('#toggle3d').click();
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.getLayoutProperty('runub-building-base', 'visibility') !== 'none'
      && !!getBuildingStats()?.settled && (getBuildingStats()?.facadeWalls ?? 0) > 0;
  })).toBe(true);
  await page.locator('#home').click();
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return !map.isMoving() && map.areTilesLoaded();
  }), { timeout: 30_000 }).toBe(true);
  const before = await page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    const stats = getBuildingStats();
    map.removeLayer('runub-architecture');
    map.removeLayer('runub-building-roof');
    return stats;
  });
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length > 10;
  })).toBe(true);
  await paintSettled(page);
  await page.screenshot({ path: info.outputPath('base-without-enhancements.png') });
  // A decoration startup failure and repeated setup must never remove/replace
  // the full-height native layer, even when optional WebGL rendering is unavailable.
  const fallback = await page.evaluate(async () => {
    const { map, addGameBuildings } = await import('/src/main.ts');
    const base = map.getLayer('runub-building-base');
    const addLayer = map.addLayer;
    map.addLayer = function (layer, before) {
      if (layer.id === 'runub-architecture') throw new Error('Simulated enhancement startup failure');
      return addLayer.call(this, layer, before);
    };
    try { addGameBuildings(); addGameBuildings(); }
    finally { map.addLayer = addLayer; }
    return {
      sameBase: map.getLayer('runub-building-base') === base,
      count: map.queryRenderedFeatures({ layers: ['runub-building-base'] }).length,
      opacity: map.getPaintProperty('runub-building-base', 'fill-extrusion-opacity'),
    };
  });
  expect(fallback.sameBase).toBe(true);
  expect(fallback.count).toBeGreaterThan(10);
  expect(fallback.opacity).toBe(1);
  await info.attach('rendering-metrics', { body: JSON.stringify({ counts, preparations, stats: before, errors }, null, 2), contentType: 'application/json' });
  console.log('Rendering metrics:', JSON.stringify({ counts, preparations, stats: before, errors }));
  expect(errors).toEqual([]);
});
