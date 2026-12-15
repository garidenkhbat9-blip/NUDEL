import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

test('Neon art direction at far, medium and near zoom with stable base volumes', async ({ page }, info) => {
  test.setTimeout(360_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  const settle = async () => {
    await expect.poll(() => page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      return !map.isMoving() && map.areTilesLoaded() && getBuildingStats()?.settled;
    }), { timeout: 90_000 }).toBe(true);
  };
  await settle();
  const samples: unknown[] = [];
  for (const camera of [
    { name: 'far', center: [106.9176, 47.9189], zoom: 14.5, pitch: 50, bearing: -15 },
    { name: 'medium', center: [106.9176, 47.9189], zoom: 16, pitch: 58, bearing: -15 },
    { name: 'near', center: [106.9176, 47.9158], zoom: 18, pitch: 62, bearing: -15 },
    { name: 'river', center: [106.925, 47.884], zoom: 15.8, pitch: 45, bearing: -15 },
  ]) {
    await page.evaluate(async camera => {
      const { map } = await import('/src/main.ts');
      map.jumpTo(camera);
    }, camera);
    await settle();
    for (const [visual, phase] of [['normal', 'day'], ['neon', 'day'], ['neon', 'night']]) {
      await page.locator(`#visual-${visual}`).click();
      await page.locator(`#time-${phase}`).click();
      await page.evaluate(async () => {
        const { map } = await import('/src/main.ts');
        await new Promise<void>(resolve => { map.once('idle', () => resolve()); map.triggerRepaint(); });
      });
      // Paint changes can schedule a final detail-discovery batch after idle.
      // Capture only after that batch and its arrival fade have finished.
      await settle();
      const state = await page.evaluate(async () => {
        const { map, getBuildingStats } = await import('/src/main.ts');
        return { base: map.getPaintProperty('runub-building-base', 'fill-extrusion-opacity'),
          roof: map.getPaintProperty('runub-building-roof', 'fill-extrusion-opacity'), stats: getBuildingStats() };
      });
      expect(state.base).toBe(1); expect(state.roof).toBe(1);
      expect(state.stats!.drawCalls).toBeLessThanOrEqual(3);
      expect(state.stats!.culledMeshes).toBe(0);
      if (camera.name === 'near') expect(state.stats!.weights.windows).toBe(1);
      samples.push({ camera: camera.name, visual, phase, ...state });
      await page.screenshot({ path: info.outputPath(`${camera.name}-${visual}-${phase}.png`) });
    }
  }
  // Same viewport and camera for both modes. Record cadence rather than assert
  // hardware-dependent FPS; geometry/draw-call limits above are deterministic.
  await page.locator('#home').click();
  await settle();
  await page.locator('#time-day').click();
  const cadence: unknown[] = [];
  for (const visual of ['normal', 'neon', 'normal', 'neon']) {
    await page.locator(`#visual-${visual}`).click();
    const result = await page.evaluate(async () => {
      const { map, getBuildingStats } = await import('/src/main.ts');
      const bearing = map.getBearing();
      const sample = async (target: number) => {
        map.easeTo({ bearing: target, duration: 1600 });
        const gaps = await new Promise<number[]>(resolve => {
          const values: number[] = []; let previous = 0;
          const frame = (time: number) => {
            if (previous) values.push(time - previous);
            previous = time;
            if (map.isMoving()) requestAnimationFrame(frame); else resolve(values);
          };
          requestAnimationFrame(frame);
        });
        gaps.sort((a, b) => a - b);
        return { frames: gaps.length, medianMs: gaps[Math.floor(gaps.length / 2)], p95Ms: gaps[Math.floor(gaps.length * .95)] };
      };
      const orbits = [await sample(bearing + 15), await sample(bearing)];
      return { orbits, drawCalls: getBuildingStats()?.drawCalls };
    });
    await settle();
    cadence.push({ visual, ...result });
  }
  console.log('Normal/Neon orbit cadence:', JSON.stringify(cadence));
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('observations.json'), JSON.stringify({ samples, cadence, errors }, null, 2));
});
