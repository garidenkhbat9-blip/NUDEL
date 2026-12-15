import { test, expect } from '@playwright/test';
import { ENVIRONMENT_THEMES } from '../src/environment-theme';

test('day streets stay darker than urban land without paper-white ground', () => {
  const theme = ENVIRONMENT_THEMES['normal-day'];
  const luminance = (hex: string) => {
    const rgb = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    });
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  const land = Math.min(...[theme.ground.base, theme.ground.urban, theme.ground.alternate].map(luminance));
  expect(luminance(theme.ground.base)).toBeLessThan(.82);
  for (const surface of [theme.road.major, theme.road.secondary, theme.road.residential]) {
    expect(land - luminance(surface)).toBeGreaterThan(.12);
  }
  expect(luminance(theme.road.major)).toBeLessThan(luminance(theme.road.secondary));
  expect(luminance(theme.road.secondary)).toBeLessThan(luminance(theme.road.residential));
});

test('a camera change during preparation never commits the obsolete building batch', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  let injected = false;
  await page.route('**/src/buildings/building-architecture.ts*', async route => {
    const response = await route.fetch();
    const source = await response.text();
    const target = 'void ready.then(() => {';
    const commit = 'context.scene.add(nextRoot);';
    injected = source.includes(target) && source.includes(commit);
    await route.fulfill({ response, body: source.replace(target, `void ready.then(async () => {
      if (!window.__heldBuildingBatch) {
        window.__heldBuildingBatch = true;
        await new Promise(resolve => { window.__releaseBuildingBatch = resolve; });
      }`).replace(commit, `
        (window.__buildingCommits ??= []).push({
          prepared: [view.center, view.zoom, view.pitch, view.bearing],
          current: [context.map.getCenter().toArray(), context.map.getZoom(), context.map.getPitch(), context.map.getBearing()]
        });
        ${commit}`) });
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => typeof (window as any).__releaseBuildingBatch), { timeout: 60_000 }).toBe('function');
  expect(injected).toBe(true);
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.921, 47.9167], zoom: 17.5, pitch: 65, bearing: 40 });
    (window as any).__releaseBuildingBatch();
  });
  await expect.poll(() => page.evaluate(async () => {
    const { map, getBuildingStats } = await import('/src/main.ts');
    return map.areTilesLoaded() && getBuildingStats()?.settled && (getBuildingStats()?.detailed ?? 0) > 0;
  }), { timeout: 60_000 }).toBe(true);
  const commits = await page.evaluate(() => (window as any).__buildingCommits as { prepared: unknown; current: unknown }[]);
  expect(commits.length).toBeGreaterThan(0);
  for (const commit of commits) expect(commit.prepared).toEqual(commit.current);
  expect(errors).toEqual([]);
});

test('temporary tree boundary logger prints pasteable longitude-latitude arrays', async ({ page }) => {
  const logged: number[][][] = [];
  page.on('console', message => {
    if (message.text().startsWith('[tree-zone coordinates] ')) {
      logged.push(JSON.parse(message.text().slice('[tree-zone coordinates] '.length)));
    }
  });
  await page.goto('/?tree-coordinates=1');
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return !!map.getLayer('runub-building-base');
  }), { timeout: 60_000 }).toBe(true);
  await page.mouse.click(800, 650);
  await page.mouse.click(1050, 700);
  await expect.poll(() => logged.length).toBe(2);
  expect(logged[1]).toHaveLength(2);
  for (const [lng, lat] of logged[1]) {
    expect(lng).toBeGreaterThan(106.69); expect(lng).toBeLessThan(107.21);
    expect(lat).toBeGreaterThan(47.69); expect(lat).toBeLessThan(48.04);
  }
});
