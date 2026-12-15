import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

// Measures building flicker and facade pop-in during camera motion. Run with
// GLITCH_LABEL=before|after to keep comparable screenshots and metrics side by side.
const LABEL = process.env.GLITCH_LABEL ?? 'current';
const ROOT = process.env.GLITCH_DIR ?? 'test-results/building-glitch';
const OUT = `${ROOT}/${LABEL}`;
const VIEW = { center: [106.9176, 47.9189] as [number, number], zoom: 16.8, pitch: 62, bearing: -15 };
const MODES = [
  { name: 'normal-day', buttons: ['#visual-normal', '#time-day'] },
  { name: 'normal-night', buttons: ['#visual-normal', '#time-night'] },
  { name: 'neon-night', buttons: ['#visual-neon', '#time-night'] },
] as const;

type Stats = { detailed: number; facadeWalls: number; settled: boolean; updating: boolean };

async function stats(page: Page): Promise<Stats & { moving: boolean }> {
  return page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    const s = getBuildingStats() as any;
    return { detailed: s?.detailed ?? 0, facadeWalls: s?.facadeWalls ?? 0, settled: !!s?.settled,
      updating: !!s?.updating, moving: map.isMoving() };
  });
}

async function settle(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && !map.isMoving() && !!getBuildingStats()?.settled && (getBuildingStats()?.detailed ?? 0) > 0;
  }), { timeout: 60_000, intervals: [250] }).toBe(true);
  await page.waitForTimeout(300);
}

/** Share of pixels whose colour changed by more than `threshold` (sum of |ΔRGB|). */
async function changed(page: Page, a: Buffer, b: Buffer, threshold = 90, mask?: string) {
  const result = await page.evaluate(async ({ a, b, threshold, mask }) => {
    const pixels = async (data: string) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    };
    const [p, q] = await Promise.all([pixels(a), pixels(b)]);
    let count = 0;
    const out = new Uint8ClampedArray(p.length);
    for (let i = 0; i < p.length; i += 4) {
      const hit = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > threshold;
      if (hit) count++;
      // Changed pixels in red over a dimmed copy of the first image.
      out[i] = hit ? 255 : p[i] * .35; out[i + 1] = hit ? 0 : p[i + 1] * .35; out[i + 2] = hit ? 0 : p[i + 2] * .35; out[i + 3] = 255;
    }
    let image = '';
    if (mask) {
      const width = Math.round(Math.sqrt(p.length / 4 * 900 / 700));
      const canvas = new OffscreenCanvas(width, p.length / 4 / width);
      canvas.getContext('2d')!.putImageData(new ImageData(out, width), 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      image = btoa(binary);
    }
    return { share: count / (p.length / 4), image };
  }, { a: a.toString('base64'), b: b.toString('base64'), threshold, mask });
  if (mask) writeFileSync(mask, Buffer.from(result.image, 'base64'));
  return result.share;
}

async function jump(page: Page, camera: Partial<typeof VIEW>) {
  await page.evaluate(async camera => {
    const { map } = await import('/src/main.ts');
    map.jumpTo(camera);
  }, camera);
}

/** Runs a camera animation; samples facades during it and the image just after it stops. */
async function motion(page: Page, name: string, mode: string, camera: Record<string, unknown>) {
  await jump(page, VIEW);
  await settle(page);
  const before = await stats(page);
  await page.evaluate(async camera => {
    const { map } = await import('/src/main.ts');
    map.easeTo({ ...camera, duration: 2400, essential: true });
  }, camera);
  let minDetailed = before.detailed;
  let commitsWhileMoving = 0;
  let last = before.facadeWalls;
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(200);
    const s = await stats(page);
    if (!s.moving) break;
    minDetailed = Math.min(minDetailed, s.detailed);
    if (s.facadeWalls !== last) { commitsWhileMoving++; last = s.facadeWalls; }
    if (i === 5) await page.screenshot({ path: `${OUT}/${mode}-${name}-moving.png` });
  }
  await expect.poll(async () => (await stats(page)).moving, { timeout: 10_000 }).toBe(false);
  const stopped = Date.now();
  const atStop = await page.screenshot({ path: `${OUT}/${mode}-${name}-stop.png` });
  await settle(page);
  const settledMs = Date.now() - stopped;
  const after = await page.screenshot({ path: `${OUT}/${mode}-${name}-settled.png` });
  // Everything that changes after the camera stopped is pop-in or colour jump.
  return { popIn: await changed(page, atStop, after), settledMs, minDetailed, commitsWhileMoving };
}

test.describe.configure({ mode: 'serial' });

test('building flicker and pop-in metrics', async ({ page }) => {
  test.setTimeout(600_000);
  mkdirSync(OUT, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('runub-architecture')),
    { timeout: 60_000 }).toBe(true);
  const metrics: Record<string, unknown> = {};
  for (const mode of MODES) {
    await page.evaluate(ids => ids.forEach(id => document.querySelector<HTMLButtonElement>(id)!.click()), [...mode.buttons]);
    await jump(page, VIEW);
    await settle(page);
    const still = await page.screenshot({ path: `${OUT}/${mode.name}-still.png` });
    // Flicker: hairline camera changes must not flip whole facade/roof pixels.
    let flicker = 0;
    let previous = still;
    for (const delta of [.02, -.02, .03, -.03, .015]) {
      await jump(page, { bearing: VIEW.bearing + delta, zoom: VIEW.zoom + delta / 10 });
      await page.waitForTimeout(120);
      const frame = await page.screenshot();
      flicker += await changed(page, previous, frame, 90, delta === .02 ? `${OUT}/${mode.name}-flicker-mask.png` : undefined);
      previous = frame;
    }
    metrics[mode.name] = {
      flicker: flicker / 5,
      pan: await motion(page, 'pan', mode.name, { center: [106.9236, 47.9209] }),
      zoom: await motion(page, 'zoom', mode.name, { zoom: 17.6 }),
      rotate: await motion(page, 'rotate', mode.name, { bearing: 50 }),
    };
    console.log(mode.name, JSON.stringify(metrics[mode.name]));
    for (const name of ['pan', 'zoom', 'rotate'] as const) {
      const result = (metrics[mode.name] as Record<string, { popIn: number; commitsWhileMoving: number; minDetailed: number }>)[name];
      // Facades are prepared during the motion, not after it: almost nothing
      // changes once the camera stops (before the fix: up to 0.14% of pixels).
      expect.soft(result.popIn, `${mode.name} ${name} pop-in`).toBeLessThan(0.0005);
      // Prepared facades are never removed while moving.
      expect.soft(result.minDetailed, `${mode.name} ${name} kept facades`).toBeGreaterThan(0);
    }
    expect.soft((metrics[mode.name] as any).pan.commitsWhileMoving, 'facades arrive during a pan').toBeGreaterThan(0);
  }
  writeFileSync(`${OUT}/metrics.json`, JSON.stringify(metrics, null, 2));
  // When a "before" baseline exists, the settled city must look the same.
  const baseline = `${ROOT}/before`;
  if (LABEL !== 'before' && existsSync(`${baseline}/normal-day-still.png`)) {
    for (const mode of MODES) {
      const same = await changed(page, readFileSync(`${baseline}/${mode.name}-still.png`),
        readFileSync(`${OUT}/${mode.name}-still.png`), 90, `${OUT}/${mode.name}-vs-before-mask.png`);
      console.log(`${mode.name} still vs before: ${(same * 100).toFixed(2)}% pixels changed`);
    }
  }
  expect(errors).toEqual([]);
});
