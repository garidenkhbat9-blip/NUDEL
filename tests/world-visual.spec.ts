import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

// Run unchanged before/after so framing, timing and observed vector data agree.
test('world art direction at fixed city, district, park and river cameras', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && !!getBuildingStats()?.settled;
  }), { timeout: 90_000 }).toBe(true);
  const observations: unknown[] = [];
  for (const camera of [
    { name: 'central', center: [106.9176, 47.9189], zoom: 16, bearing: -15, pitch: 58 },
    { name: 'district', center: [106.8975, 47.9175], zoom: 16, bearing: -15, pitch: 58 },
    { name: 'park', center: [106.945, 47.899], zoom: 15.8, bearing: -15, pitch: 50 },
    { name: 'river', center: [106.925, 47.884], zoom: 15.3, bearing: -15, pitch: 45 },
    { name: 'botanical-garden', center: [107.000, 47.9105], zoom: 16.6, bearing: -15, pitch: 50 },
  ]) {
    await page.evaluate(async camera => {
      const { map } = await import('/src/main.ts');
      await new Promise<void>(resolve => {
        map.once('idle', () => resolve());
        map.jumpTo(camera); map.triggerRepaint();
      });
    }, camera);
    await expect.poll(() => page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      return map.areTilesLoaded() && getBuildingStats()?.settled;
    }), { timeout: 90_000 }).toBe(true);
    const schema = await page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      return {
        stats: getBuildingStats(),
        features: Object.fromEntries(['landcover', 'landuse', 'park', 'water', 'waterway', 'transportation'].map(sourceLayer => {
          const features = map.querySourceFeatures('openmaptiles', { sourceLayer });
          const samples = new Map<string, unknown>();
          for (const f of features) {
            const p = f.properties;
            const key = [p.class, p.subclass, p.surface].join('/');
            if (!samples.has(key)) samples.set(key, p);
          }
          return [sourceLayer, { count: features.length, samples: [...samples.values()] }];
        })),
        layers: map.getStyle().layers.filter(l => l.type === 'fill' || l.type === 'line')
          .map(l => ({ id: l.id, sourceLayer: 'source-layer' in l ? l['source-layer'] : '', paint: l.paint })),
      };
    });
    observations.push({ camera, ...schema });
    console.log('World camera:', camera.name, JSON.stringify({ stats: schema.stats, features: schema.features }));
    for (const visual of camera.name === 'central' ? ['normal', 'neon'] : ['normal']) {
      await page.locator(`#visual-${visual}`).click();
      for (const phase of ['day', 'night']) {
        await page.locator(`#time-${phase}`).click();
        await page.evaluate(async () => {
          const { map } = await import('/src/main.ts');
          await new Promise<void>(resolve => { map.once('idle', () => resolve()); map.triggerRepaint(); });
        });
        await page.screenshot({ path: info.outputPath(`${camera.name}-${visual}-${phase}.png`) });
      }
    }
    if (camera.name === 'central') {
      await page.locator('#visual-normal').click();
      await page.locator('#time-day').click();
      const cadence = await page.evaluate(async () => {
        const { map } = await import('/src/main.ts');
        const sample = async (bearing: number) => {
          map.easeTo({ bearing, duration: 1600 });
          const times = await new Promise<number[]>(resolve => {
            let last = 0; const gaps: number[] = [];
            const tick = (now: number) => {
              if (last) gaps.push(now - last); last = now;
              if (map.isMoving()) requestAnimationFrame(tick); else resolve(gaps);
            }; requestAnimationFrame(tick);
          });
          times.sort((a, b) => a - b);
          return { frames: times.length, medianMs: times[Math.floor(times.length / 2)], p95Ms: times[Math.floor(times.length * .95)] };
        };
        return [await sample(0), await sample(-15)];
      });
      observations.push({ cadence }); console.log('World orbit cadence:', JSON.stringify(cadence));
    }
  }
  await writeFile(info.outputPath('world-observations.json'), JSON.stringify({ observations, errors }, null, 2));
  expect(errors).toEqual([]);
});
