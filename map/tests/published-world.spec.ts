import { test, expect, type Page } from '@playwright/test';
import { fromVectorTileJs } from '@maplibre/vt-pbf';

// One building on Sükhbaatar Square, served as every OpenFreeMap tile, so the test needs no network.
const SQUARE: [number, number][] = [[106.9172, 47.9186], [106.9180, 47.9186], [106.9180, 47.9191], [106.9172, 47.9191], [106.9172, 47.9186]];

function toTile([lng, lat]: [number, number], z: number, x: number, y: number) {
  const n = 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: Math.round(((lng + 180) / 360 * n - x) * 4096),
    y: Math.round(((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - y) * 4096),
  };
}

function buildingTile(z: number, x: number, y: number): Buffer {
  const ring = SQUARE.map(p => toTile(p, z, x, y));
  // Only the tiles the building is on carry it, as in real map data.
  const inside = ring.some(p => p.x > -64 && p.x < 4160 && p.y > -64 && p.y < 4160);
  if (!inside) return Buffer.from(fromVectorTileJs({ layers: {} } as never));
  const feature = { id: 7, type: 3, properties: { render_height: 40, render_min_height: 0 }, loadGeometry: () => [ring] };
  const layer = { name: 'building', version: 2, extent: 4096, length: 1, feature: () => feature };
  return Buffer.from(fromVectorTileJs({ layers: { building: layer } } as never));
}

async function serveTiles(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', route => {
    const url = route.request().url();
    if (/\/planet\/?$/.test(url)) return route.fulfill({ json: {
      tilejson: '3.0.0', minzoom: 0, maxzoom: 14, bounds: [-180, -85, 180, 85],
      tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'],
    } });
    const m = url.match(/\/planet\/test\/(\d+)\/(\d+)\/(\d+)\.pbf/);
    if (!m) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: buildingTile(+m[1], +m[2], +m[3]), contentType: 'application/x-protobuf' });
  });
}

const buildings = (page: Page) => page.evaluate(async () => {
  const { map } = await import('/src/main.ts');
  return map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }).length;
});
const hasObjects = (page: Page) => page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('studio-objects'));

test('without a published world the map loads its tiles as before', async ({ page }) => {
  await serveTiles(page);
  await page.goto('/');
  await expect.poll(() => buildings(page), { timeout: 20_000 }).toBeGreaterThan(0);
  expect(await hasObjects(page)).toBe(false);
});

test('a published world cuts its replaced building out and shows its objects', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await serveTiles(page);
  await page.route('**/world/world.json', route => route.fulfill({ json: {
    format: 1, publishedAt: '2026-12-22T03:00:00Z',
    objects: [{ id: 'robot', assetId: 'module:walking-mecha', name: 'Робот', lng: 106.9176, lat: 47.9189,
      altitude: 0, heading: 0, pitch: 0, roll: 0, scale: 1, visible: true, module: { atmosphere: 'auto' } }],
    hidden: [{ id: 7, footprint: [SQUARE] }],
    assets: {},
  } }));
  await page.goto('/');
  await expect.poll(() => hasObjects(page), { timeout: 20_000 }).toBe(true);
  // Tiles have loaded (the source is there) and the square's building is not in them.
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isSourceLoaded('openmaptiles')), { timeout: 20_000 }).toBe(true);
  expect(await buildings(page)).toBe(0);
  expect(errors).toEqual([]);
  if (process.env.WORLD_SHOT) {
    await page.evaluate(async () => { const { map } = await import('/src/main.ts'); map.jumpTo({ center: [106.9176, 47.9189], zoom: 17.6, pitch: 55 }); });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: process.env.WORLD_SHOT });
  }
});
