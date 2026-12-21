import { expect, test } from '@playwright/test';

test.describe('responsive map attribution', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test('keeps credits accessible without covering My Location', async ({ page, context }) => {
    const openStreetMapLicense = 'https://www.openstreetmap.org/copyright';
    await page.route('**/styles/*.json', route => route.fulfill({
      json: {
        version: 8,
        sources: {
          credits: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
            attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> © '
              + '<a href="https://openmaptiles.org/">OpenMapTiles</a> Data from '
              + `<a href="${openStreetMapLicense}" target="_blank">OpenStreetMap</a>`,
          },
        },
        layers: [{ id: 'credits', type: 'circle', source: 'credits' }],
      },
    }));
    await page.route('**/data/*.geojson', route => route.fulfill({ json: { type: 'FeatureCollection', features: [] } }));
    await context.route(openStreetMapLicense, route => route.fulfill({ body: 'OpenStreetMap license' }));
    await page.goto('/');

    const attribution = page.locator('.maplibregl-ctrl-attrib');
    const toggle = attribution.locator('summary');
    const license = attribution.getByRole('link', { name: 'OpenStreetMap', exact: true });
    await expect(attribution).toHaveCount(1);
    await expect(toggle).toBeVisible();
    await expect(attribution).toHaveJSProperty('open', false, { timeout: 1500 });
    await expect(license).toBeHidden();
    await expect(toggle).toHaveAccessibleName('Газрын зургийн лиценз');
    const compact = await toggle.boundingBox();
    expect(compact?.width).toBe(24);
    expect(compact?.height).toBe(24);

    await toggle.tap();
    await expect(attribution).toHaveJSProperty('open', true);
    for (const name of ['MapLibre', 'OpenFreeMap', 'OpenMapTiles', 'OpenStreetMap']) {
      await expect(attribution.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await expect(license).toHaveAttribute('href', openStreetMapLicense);
    const creditsBox = (await attribution.locator('.maplibregl-ctrl-attrib-inner').boundingBox())!;
    const recenterBox = (await page.locator('button#home').boundingBox())!;
    expect(creditsBox.y).toBeGreaterThanOrEqual(recenterBox.y + recenterBox.height);
    expect(creditsBox.x).toBeGreaterThanOrEqual(0);
    const [popup] = await Promise.all([page.waitForEvent('popup'), license.tap()]);
    await expect(popup).toHaveURL(openStreetMapLicense);
    await popup.close();

    await toggle.press('Enter');
    await expect(attribution).toHaveJSProperty('open', false);
    await toggle.press('Enter');
    await expect(license).toBeVisible();

    await page.reload();
    await expect(toggle).toBeVisible();
    await expect(attribution).toHaveJSProperty('open', false, { timeout: 1500 });
    await page.evaluate(async () => {
      const { map } = await import('/src/main.ts');
      const loaded = new Promise<void>(resolve => { map.once('style.load', () => resolve()); });
      map.setStyle('/styles/night.json', { diff: false });
      await loaded;
    });
    await expect(attribution).toHaveJSProperty('open', false);
    await expect(license).toBeHidden();
    await toggle.tap();
    await expect(license).toBeVisible();

    await page.setViewportSize({ width: 900, height: 568 });
    await expect(toggle).toBeVisible();
    await expect(license).toBeVisible();
  });
});

test('desktop map controls keep their actions and dismiss cleanly', async ({ page }) => {
  await page.goto('/');
  const layers = page.getByRole('button', { name: 'Layers', exact: true });
  const panel = page.locator('#layers-panel');
  await expect(layers).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.locator('.brand, .toolbar')).toHaveCount(0);
  await expect(page.locator('.maplibregl-ctrl-compass')).toHaveCount(1);
  // No zoom buttons anywhere in the DOM: zoom is pinch / double-tap / wheel.
  await expect(page.locator('.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /zoom in|zoom out/i })).toHaveCount(0);

  await layers.click();
  await expect(layers).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Close layers' })).toBeFocused();
  // Neon is the only style: no style picker, only Өдөр / Шөнө / Авто.
  await expect(page.locator('[id^="visual-"]')).toHaveCount(0);
  await expect(page.locator('#layers-panel .setting-group button')).toHaveText(['Өдөр', 'Шөнө', 'Авто']);
  for (const id of ['time-night', 'time-day', 'time-auto']) {
    await page.locator(`#${id}`).click();
    await expect(page.locator(`#${id}`)).toHaveAttribute('aria-pressed', 'true');
  }
  const toggle = page.getByRole('switch', { name: '3D барилга' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  const track = () => toggle.locator('.switch-track').evaluate(element => getComputedStyle(element).backgroundColor);
  expect(await track()).toBe('rgb(112, 228, 196)');
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect.poll(track).toBe('rgb(196, 199, 197)');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts' /* @vite-ignore */)).map
    .getLayoutProperty('runub-building-base', 'visibility'))).toBe('none');
  await page.screenshot({ path: 'test-results/control-ui-3d-off.png' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts' /* @vite-ignore */)).map
    .getLayoutProperty('runub-building-base', 'visibility'))).toBe('visible');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(layers).toBeFocused();
  await layers.click();
  await page.getByRole('button', { name: 'Close layers' }).click();
  await expect(panel).toBeHidden();
  await layers.click();
  await layers.click();
  await expect(panel).toBeHidden();
  await layers.click();
  await page.locator('#map').click({ position: { x: 50, y: 200 } });
  await expect(panel).toBeHidden();

  // Exercise the unchanged native navigation and Center handlers on the real map.
  const mapState = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts' /* @vite-ignore */);
    return { zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), center: map.getCenter().toArray(), pinch: map.touchZoomRotate.isEnabled() };
  });
  const before = await mapState();
  await page.locator('#map canvas').dblclick({ position: { x: 600, y: 500 } });
  await expect.poll(async () => (await mapState()).zoom).toBeGreaterThan(before.zoom);
  await page.locator('.maplibregl-ctrl-compass').click();
  await expect.poll(async () => Math.abs((await mapState()).bearing)).toBeLessThan(0.1);
  await page.getByRole('button', { name: 'Center map' }).click();
  await expect.poll(async () => (await mapState()).zoom).toBeCloseTo(16.4, 1);
  const centered = await mapState();
  expect(centered.center[0]).toBeCloseTo(106.9176, 3);
  expect(centered.center[1]).toBeCloseTo(47.9189, 3);
  expect(centered.pitch).toBeCloseTo(58, 1);
  expect(centered.bearing).toBeCloseTo(-22, 1);
  expect(centered.pinch).toBe(true);
  await page.screenshot({ path: 'test-results/control-ui-desktop.png' });
});

test('mobile controls fit, retain attribution and support touch dismissal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:5173/');
  const layers = page.getByRole('button', { name: 'Layers', exact: true });
  await expect(layers).toBeVisible();
  await expect(page.locator('.maplibregl-ctrl-compass')).toBeVisible();
  await expect(page.locator('.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out')).toHaveCount(0);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible();
  const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
  const status = await page.locator('#status').boundingBox();
  if (status) expect(status.y + status.height).toBeLessThan(attribution!.y);
  const pinchEnabled = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts' /* @vite-ignore */);
    return map.touchZoomRotate.isEnabled();
  });
  expect(pinchEnabled).toBe(true);
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts' /* @vite-ignore */);
    return map.isStyleLoaded();
  }), { timeout: 30_000 }).toBe(true);
  await page.screenshot({ path: 'test-results/control-ui-mobile.png' });
  await layers.tap();
  await expect(page.locator('#layers-panel')).toBeVisible();
  for (const button of await page.locator('#layers-panel button, .floating-control, .maplibregl-ctrl-compass').all()) {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  }
  await page.screenshot({ path: 'test-results/control-ui-mobile-layers.png' });
  await page.getByRole('button', { name: 'Close layers' }).tap();
  await expect(page.locator('#layers-panel')).toBeHidden();
  await layers.tap();
  await page.touchscreen.tap(40, 500);
  await expect(page.locator('#layers-panel')).toBeHidden();

  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await layers.tap();
    const box = await page.locator('#layers-panel').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    expect(box!.y + box!.height).toBeLessThan(viewport.height);
    await page.locator('#toggle3d').scrollIntoViewIfNeeded();
    await expect(page.locator('#toggle3d')).toBeInViewport();
    await page.getByRole('button', { name: 'Close layers' }).tap();
    await expect(page.locator('.maplibregl-ctrl-attrib')).toBeVisible();
  }
  await context.close();
});
