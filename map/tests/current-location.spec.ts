import { test, expect } from '@playwright/test';
import { localPosition, originAt } from 'maplibre-landmarks';
import { expandPiece, expandRing, footprintAt, polygonContains } from '../src/buildings/building-footprint';

const fix = (longitude = 106.9176, latitude = 47.9189) => ({
  longitude, latitude, accuracy: 8, timestamp: Date.now(),
});

test('bridge beacon anchors, moves smoothly, centers once, survives style reload and clears on denial', async ({ page }) => {
  const errors: string[] = [];
  const failedRequests: string[] = [];
  page.on('requestfailed', request => failedRequests.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    // Like the app's WebView: answers ready/request only, ignores other types (e.g. nudel.viewport).
    (window as any).ReactNativeWebView = { postMessage: (data: string) => {
      if (!['nudel.location.ready', 'nudel.location.request'].includes(JSON.parse(data).type)) return;
      document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
        type: 'nudel.location', version: 1, status: 'locating', location: null,
      }) }));
    } };
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('runub-building-base'))).toBe(true);
  // Tile service availability is external to the GPS feature. Give the visual
  // capture a chance to include the city, and report failures without hiding them.
  try {
    await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map
      .queryRenderedFeatures({ layers: ['runub-building-base'] }).length), { timeout: 20_000 }).toBeGreaterThan(0);
  } catch {
    console.log('City tiles unavailable during marker visual check:', failedRequests.slice(0, 5));
  }
  const send = (location: ReturnType<typeof fix> | null, status = 'ready') => page.evaluate(({ location, status }) => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.location', version: 1, status, location }) }));
  }, { location, status });
  const position = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const layer = map.getLayer('nudel-current-location') as any;
    const module = layer?.implementation?.module;
    return { visible: module?.root.visible, target: module?.target,
      center: map.getCenter().toArray(), moving: map.isMoving(),
      local: module?.root.position.toArray(), scale: module?.root.scale.x,
      buildings: !!map.getLayer('runub-building-base'), trees: !!map.getLayer('runub-forest-trees') };
  });
  await send(fix());
  await expect.poll(async () => (await position()).visible).toBe(true);
  await expect.poll(async () => (await position()).moving).toBe(false);
  expect((await position()).center[0]).toBeCloseTo(106.9176, 6);
  await page.screenshot({ path: 'test-results/current-location/bridge-beacon.png' });
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.9186, 47.9199], bearing: 65, pitch: 65 });
  });
  const next = fix(106.9180, 47.9191);
  await send(next);
  await expect.poll(async () => (await position()).target?.[0]).toBeCloseTo(next.longitude, 6);
  await expect.poll(async () => {
    const state = await position();
    const expected = localPosition(originAt(state.center), [106.9180, 47.9191]);
    return Math.hypot(state.local[0] - expected[0], state.local[2] - expected[2]);
  }).toBeLessThan(.05);
  const state = await position();
  expect(state.center[0]).toBeCloseTo(106.9186, 6);
  expect(state.buildings && state.trees).toBe(true);
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.setStyle('/styles/night.json', { diff: false });
  });
  await expect.poll(async () => (await position()).visible).toBe(true);
  expect((await position()).center[0]).toBeCloseTo(106.9186, 6);
  await page.screenshot({ path: 'test-results/current-location/bridge-beacon-night.png' });
  await send(null, 'permission-denied');
  await expect.poll(async () => (await position()).visible).toBe(false);
  expect(errors).toEqual([]);
});

test('standalone browser fallback follows GPS without following the camera; denial is harmless', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ longitude: 106.9176, latitude: 47.9189, accuracy: 8 });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return (map.getLayer('nudel-current-location') as any)?.implementation?.module?.root.visible;
  })).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isMoving())).toBe(false);
  await context.setGeolocation({ longitude: 106.918, latitude: 47.919, accuracy: 8 });
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return (map.getLayer('nudel-current-location') as any)?.implementation?.module?.target?.[0];
  })).toBeCloseTo(106.918, 6);
  expect(await page.evaluate(async () => (await import('/src/main.ts')).map.getCenter().lng)).toBeCloseTo(106.9176, 6);
  await context.clearPermissions();
  await context.setGeolocation(null);
  await page.reload();
  await expect.poll(() => page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('runub-building-base'))).toBe(true);
  expect(await page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('nudel-current-location'))).toBe(false);
});

test('GPS pin size, roof clearance and weak fixes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto('/');
  const send = (longitude: number, accuracy = 8, status = 'ready', age = 0) => page.evaluate(
    ({ longitude, accuracy, status, age }) => {
      const location = status === 'ready' ? { longitude, latitude: 47.9189, accuracy, timestamp: Date.now() - age } : null;
      window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.location', version: 1, status, location }) }));
    }, { longitude, accuracy, status, age });
  const camera = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return { center: map.getCenter().toArray(), bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom(), moving: map.isMoving() };
  });
  await expect.poll(() => page.evaluate(async () => !!(await import('/src/main.ts')).map.getLayer('runub-building-base'))).toBe(true);
  const before = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.921, 47.92], bearing: 37, pitch: 51, zoom: 15 });
    return map.getCenter().lng;
  });
  await send(106.9176, 8, 'locating');
  await send(106.9176, 8, 'ready', 20_000);
  expect((await camera()).center[0]).toBeCloseTo(before, 6);
  await send(106.9176);
  await expect.poll(async () => (await camera()).moving).toBe(false);
  expect(await camera()).toMatchObject({ bearing: 37, pitch: 51, zoom: 15 });
  expect((await camera()).center[0]).toBeCloseTo(106.9176, 6);

  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const layer = map.getLayer('nudel-current-location') as any;
    const { pin, root } = layer.implementation.module;
    const scene = layer.implementation.scene;
    const draw = scene.onBeforeRender;
    const bounds = pin.children[0].geometry.boundingBox;
    const point = root.position.clone();
    scene.onBeforeRender = (...args: any[]) => {
      draw(...args);
      if (!root.visible) return;
      const bottom = pin.localToWorld(point.set(0, bounds.min.y, 0)).project(args[2]).y;
      const top = pin.localToWorld(point.set(0, bounds.max.y, 0)).project(args[2]).y;
      (window as any).pinMetrics = {
        zoom: map.getZoom(), pixels: Math.abs(top - bottom) * map.getCanvas().clientHeight / 2,
        anchor: root.position.y, lift: pin.position.y,
        longitude: layer.implementation.module.target?.[0],
      };
    };
    const query = map.queryRenderedFeatures.bind(map);
    map.queryTerrainElevation = () => 7;
    map.queryRenderedFeatures = (geometry, options) => options?.layers?.length === 1
      && options.layers[0] === 'runub-building-base' ? [
        { geometry: { type: 'Polygon', coordinates: [[[106.9175, 47.9188], [106.9177, 47.9188], [106.9177, 47.919], [106.9175, 47.919], [106.9175, 47.9188]]] }, properties: { render_height: 24 } },
        { geometry: { type: 'Polygon', coordinates: [[[106.918, 47.9188], [106.919, 47.9188], [106.919, 47.919], [106.918, 47.9188]]] }, properties: { render_height: 100 } },
      ] as any : query(geometry, options);
  });
  const metrics = () => page.evaluate(() => (window as any).pinMetrics);
  for (const [zoom, pitch, bearing] of [[12.5, 0, 0], [16.4, 55, 37], [19.2, 68, -110]]) {
    await page.evaluate(async camera => (await import('/src/main.ts')).map.jumpTo(camera), { zoom, pitch, bearing });
    await expect.poll(async () => (await metrics())?.zoom).toBeCloseTo(zoom, 2);
    expect((await metrics()).pixels).toBeGreaterThanOrEqual(44);
    expect((await metrics()).pixels).toBeLessThanOrEqual(56);
  }
  await expect.poll(async () => (await metrics()).lift).toBeGreaterThan(24);
  expect((await metrics()).lift).toBeLessThan(35);
  expect((await metrics()).anchor).toBe(7);

  await send(106.9176);
  await send(106.91764, 40);
  expect((await metrics()).longitude).toBeCloseTo(106.9176, 6);
  await send(106.91764, 30);
  // An older precise point will yield to a materially different new fix.
  await send(106.9182, 30);
  await page.evaluate(async () => (await import('/src/main.ts')).map.jumpTo({ zoom: 17 }));
  await expect.poll(async () => (await metrics()).longitude).toBeCloseTo(106.9182, 6);
  await expect.poll(async () => (await metrics()).lift).toBeLessThan(5);
  expect((await camera()).center[0]).toBeCloseTo(106.9176, 6);
  await send(106.9183, 80, 'poor-accuracy');
  await expect(page.locator('#status')).toHaveText('GPS accuracy is low');
});

test('GPS recenter restores the startup 3D view from extreme camera positions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/styles/*.json', route => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route('**/data/*.geojson', route => route.fulfill({ json: { type: 'FeatureCollection', features: [] } }));
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto('/');
  const crosshair = page.locator('button#home');
  await expect(crosshair).toBeVisible();
  const camera = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return { center: map.getCenter().toArray(), bearing: map.getBearing(), pitch: map.getPitch(),
      zoom: map.getZoom(), moving: map.isMoving() };
  });
  const send = (status: string, target?: [number, number]) => page.evaluate(({ status, target }) => {
    const location = target && { longitude: target[0], latitude: target[1], accuracy: 8, timestamp: Date.now() };
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.location', version: 1, status, location }) }));
  }, { status, target });
  const startup = await camera();
  const pan = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.921, 47.92], zoom: 15, pitch: 46, bearing: 52 });
  });
  await pan();
  const panned = await camera();
  await send('permission-denied');
  await crosshair.click();
  await expect(page.locator('#status')).toHaveText('Location unavailable');
  expect(await camera()).toEqual(panned);

  const fixTarget: [number, number] = [106.9182, 47.9193];
  await send('ready', fixTarget);
  const pinTarget = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const layer = map.getLayer('nudel-current-location') as any;
    const marker = layer?.implementation?.module;
    return marker?.root.visible ? marker.target : null;
  });
  await expect.poll(pinTarget).toEqual(fixTarget);
  await expect.poll(async () => (await camera()).moving).toBe(false);
  await pan();
  await send('ready', fixTarget);
  expect(await camera()).toEqual(panned);
  expect(fixTarget).not.toEqual(startup.center);
  for (const view of [
    { center: [18.4, -33.9], zoom: 0, pitch: 0, bearing: 137 },
    { center: [-122.4, 37.77], zoom: 16, pitch: 65, bearing: -160 },
    { center: [106.98, 47.94], zoom: 21, pitch: 68, bearing: 120 },
    { center: [106.921, 47.92], zoom: 15, pitch: 20, bearing: 52 },
  ]) {
    await page.evaluate(async view => {
      const { map } = await import('/src/main.ts');
      map.jumpTo({ ...view, center: [view.center[0], view.center[1]] });
    }, view);
    await send('ready', fixTarget);
    await crosshair.click({ clickCount: view.zoom === 0 ? 2 : 1 });
    await expect.poll(camera).toMatchObject({
      center: [expect.closeTo(fixTarget[0], 6), expect.closeTo(fixTarget[1], 6)],
      zoom: expect.closeTo(startup.zoom, 6),
      pitch: expect.closeTo(startup.pitch, 6),
      bearing: expect.closeTo(startup.bearing, 6),
      moving: false,
    });
  }

  await send('permission-denied');
  await pan();
  await crosshair.click();
  await expect(page.locator('#status')).toHaveText('Location unavailable');
  expect(await camera()).toEqual(panned);
});

test('GPS glow stays bounded from world scale to close 3D zoom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/styles/*.json', route => route.fulfill({
    json: { version: 8, sources: {}, layers: [{ id: 'test-background', type: 'background',
      paint: { 'background-color': '#172839' } }] },
  }));
  await page.route('**/data/*.geojson', route => route.fulfill({ json: { type: 'FeatureCollection', features: [] } }));
  await page.addInitScript(() => { (window as any).ReactNativeWebView = { postMessage: () => {} }; });
  await page.goto('/');
  const target: [number, number] = [106.9182, 47.9193];
  await page.evaluate(target => {
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.location', version: 1, status: 'ready',
      location: { longitude: target[0], latitude: target[1], accuracy: 8, timestamp: Date.now() },
    }) }));
  }, target);
  await expect.poll(() => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return !!map.getLayer('nudel-current-location') && !map.isMoving();
  })).toBe(true);

  const visual = (zoom: number, pitch: number, bearing: number) => page.evaluate(async view => {
    const { map } = await import('/src/main.ts');
    const layer = map.getLayer('nudel-current-location') as any;
    const { root, pin, ring } = layer.implementation.module;
    const scene = layer.implementation.scene;
    const halo = root.getObjectByProperty('isSprite', true);
    const draw = scene.onBeforeRender;
    const point = root.position.clone();
    const bounds = pin.children[0].geometry.boundingBox;
    return new Promise<{
      visible: boolean; pinPixels: number; haloWorldMeters: number; ringWorldMeters: number; haloPixels: number;
    }>(resolve => {
      scene.onBeforeRender = (...args: any[]) => {
        scene.onBeforeRender = draw;
        draw(...args);
        const camera = args[2];
        const canvas = map.getCanvas();
        const projectY = (y: number) => pin.localToWorld(point.set(0, y, 0)).project(camera).y;
        const haloWorldMeters = root.visible && halo.visible ? halo.getWorldScale(point).x : 0;
        const haloCenter = halo.getWorldPosition(point);
        const haloEdge = point.clone().setFromMatrixColumn(camera.matrixWorld, 0).normalize()
          .multiplyScalar(haloWorldMeters).add(haloCenter);
        const haloPixels = haloWorldMeters ? Math.abs(haloEdge.project(camera).x - haloCenter.project(camera).x) * canvas.clientWidth / 2 : 0;
        resolve({
          visible: root.visible,
          pinPixels: root.visible ? Math.abs(projectY(bounds.max.y) - projectY(bounds.min.y)) * canvas.clientHeight / 2 : 0,
          haloWorldMeters,
          ringWorldMeters: root.visible && ring.visible ? ring.getWorldScale(point).x * 2.04 : 0,
          haloPixels,
        });
      };
      map.jumpTo(view);
    });
  }, { center: target, zoom, pitch, bearing });

  const world = await visual(0, 68, 177);
  const distant = await visual(9, 40, 30);
  const local = await visual(16, 58, -15);
  const close = await visual(21, 68, 137);
  expect(world).toMatchObject({ visible: false, haloWorldMeters: 0, ringWorldMeters: 0 });
  expect(distant).toMatchObject({ haloWorldMeters: 0, ringWorldMeters: 0 });
  for (const view of [local, close]) {
    expect(view.visible).toBe(true);
    expect(view.pinPixels).toBeGreaterThanOrEqual(44);
    expect(view.pinPixels).toBeLessThanOrEqual(56);
    expect(view.haloWorldMeters).toBeGreaterThan(0);
    expect(view.haloWorldMeters).toBeLessThanOrEqual(400);
    expect(view.haloPixels).toBeLessThan(80);
    expect(view.ringWorldMeters).toBeGreaterThan(0);
  }
  await visual(0, 0, -100);
  const screenshot = await page.screenshot();
  const yellowCoverage = await page.evaluate(async png => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let yellow = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] > 140 && data[index + 1] > 110
        && data[index] > data[index + 2] * 1.5 && data[index + 1] > data[index + 2] * 1.3) yellow++;
    }
    return yellow / (data.length / 4);
  }, screenshot.toString('base64'));
  expect(yellowCoverage).toBeLessThan(.001);
});

test('the building around the user lights up only after steady, precise fixes inside it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { (window as any).ReactNativeWebView = { postMessage: () => {} }; });
  await page.goto('/');
  const spots = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    if (!map.areTilesLoaded() || !map.getLayer('runub-building-base')) return null;
    const { buildingsAt } = await import('/src/current-building.ts');
    const canvas = map.getCanvas();
    let inside: number[] | undefined, outside: number[] | undefined;
    for (let y = 250; y < canvas.clientHeight - 150; y += 12) for (let x = 60; x < canvas.clientWidth - 60; x += 12) {
      const point = map.unproject([x, y]).toArray() as [number, number];
      if (buildingsAt(map, point).length) inside ??= point; else outside ??= point;
    }
    return inside && outside ? { inside, outside } : null;
  });
  await expect.poll(spots, { timeout: 45_000 }).not.toBeNull();
  const { inside, outside } = (await spots())!;
  const send = (point: number[], accuracy = 8) => page.evaluate(({ point, accuracy }) => {
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.location', version: 1, status: 'ready',
      location: { longitude: point[0], latitude: point[1], accuracy, timestamp: Date.now() } }) }));
  }, { point, accuracy });
  const state = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const marker = (map.getLayer('nudel-current-location') as any)?.implementation?.module;
    const source = map.getSource('nudel-current-building') as any;
    return {
      opacity: map.getLayer('nudel-current-building')
        ? map.getPaintProperty('nudel-current-building', 'fill-extrusion-opacity') as number : 0,
      buildings: (await source?.getData())?.features.length ?? 0,
      ring: marker?.ring.visible, circle: marker?.accuracyCircle.visible, radius: marker?.radius,
      circleColor: marker?.accuracyFill.material.color.getHexString(), circleOpacity: marker?.accuracyFill.material.opacity,
    };
  });
  const lit = async () => (await state()).opacity > 0 || (await state()).buildings > 0;

  // One or two fixes are not enough; the third in a row lights the building.
  await send(inside);
  await send(inside);
  await page.waitForTimeout(400);
  expect(await lit()).toBe(false);
  await send(inside);
  await expect.poll(async () => (await state()).opacity).toBeGreaterThan(.3);
  await expect.poll(async () => (await state()).ring).toBe(false);
  expect(await state()).toMatchObject({ buildings: 1, circle: true, circleColor: '70e4c4' });
  expect((await state()).circleOpacity).toBeLessThanOrEqual(.12);
  expect((await state()).circleOpacity).toBeGreaterThan(0);
  expect((await state()).radius).toBeCloseTo(8, 1);
  expect((await state()).opacity).toBeLessThanOrEqual(.81);

  // Keep the light across a style reload.
  await page.evaluate(async () => (await import('/src/main.ts')).map.setStyle('/styles/night.json', { diff: false }));
  await expect.poll(async () => (await state()).opacity, { timeout: 20_000 }).toBeGreaterThan(.3);

  // A single jump outside keeps the light; walking out (steady fixes outside) turns it off.
  await send(outside);
  await page.waitForTimeout(400);
  expect((await state()).buildings).toBe(1);
  for (let i = 0; i < 9; i += 1) await send(outside);
  await expect.poll(async () => (await state()).buildings).toBe(0);
  await expect.poll(async () => (await state()).ring).toBe(true);
  expect((await state()).opacity).toBe(0);

  for (let i = 0; i < 10; i += 1) await send(inside);
  await expect.poll(async () => (await state()).opacity).toBeGreaterThan(.3);
  // The map briefly prefers a precise fix over a vague one, so wait that window out.
  await page.waitForTimeout(3200);
  // Up to 40 m the building stays lit...
  await send(inside, 35);
  await expect.poll(async () => (await state()).radius).toBeCloseTo(35, 0);
  expect((await state()).buildings).toBe(1);
  await page.waitForTimeout(3200);
  // ...beyond it the light goes off.
  await send(inside, 45);
  await expect.poll(async () => (await state()).buildings).toBe(0);
  await expect.poll(async () => (await state()).radius).toBeCloseTo(45, 0);
  expect(errors).toEqual([]);
});

test('the accuracy circle is the accuracy radius in meters at every zoom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { (window as any).ReactNativeWebView = { postMessage: () => {} }; });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isStyleLoaded())).toBe(true);
  await page.evaluate(() => {
    window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.location', version: 1, status: 'ready',
      location: { longitude: 106.9176, latitude: 47.9189, accuracy: 20, timestamp: Date.now() } }) }));
  });
  await expect.poll(() => page.evaluate(async () => {
    const module = ((await import('/src/main.ts')).map.getLayer('nudel-current-location') as any)?.implementation?.module;
    return module ? Math.round(module.radius) : null;
  })).toBe(20);
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const layer = map.getLayer('nudel-current-location') as any;
    const { accuracyCircle, root } = layer.implementation.module;
    const scene = layer.implementation.scene;
    const draw = scene.onBeforeRender;
    scene.onBeforeRender = (...args: any[]) => {
      draw(...args);
      const camera = args[2];
      const centre = accuracyCircle.localToWorld(root.position.clone().set(0, 0, 0)).project(camera);
      const edge = accuracyCircle.localToWorld(root.position.clone().set(1, 0, 0)).project(camera);
      const canvas = map.getCanvas();
      (window as any).circleMetrics = { zoom: map.getZoom(),
        pixels: Math.hypot((edge.x - centre.x) * canvas.clientWidth / 2, (edge.y - centre.y) * canvas.clientHeight / 2) };
    };
  });
  for (const zoom of [15, 17, 19]) {
    const expected = await page.evaluate(async zoom => {
      const { map } = await import('/src/main.ts');
      map.jumpTo({ center: [106.9176, 47.9189], zoom, pitch: 0, bearing: 0 });
      // 20 m east, measured on the map's own projection.
      const step = 20 / (111_320 * Math.cos(47.9189 * Math.PI / 180));
      const a = map.project([106.9176, 47.9189]);
      const b = map.project([106.9176 + step, 47.9189]);
      return Math.hypot(b.x - a.x, b.y - a.y);
    }, zoom);
    await expect.poll(() => page.evaluate(() => (window as any).circleMetrics?.zoom)).toBeCloseTo(zoom, 2);
    const { pixels } = await page.evaluate(() => (window as any).circleMetrics);
    expect(Math.abs(pixels - expected) / expected).toBeLessThan(.03);
  }
});

test('only the building around the point is copied, joined across tiles with its courtyard open', async () => {
  const box = (west: number, south: number, east: number, north: number) =>
    [[west, south], [east, south], [east, north], [west, north], [west, south]];
  // One 6x6 building with a 2x2 courtyard, cut by two tiles that overlap between 3 and 3.4,
  // plus an equally tall neighbor that the tile stores in the same feature.
  const unit = (rings: number[][][]) => rings.map(ring => ring.map(([x, y]) => [x / 10_000, y / 10_000]));
  const south = [unit([box(0, 0, 6, 3.4), box(2, 2, 4, 3.4).reverse()]), unit([box(20, 0, 25, 2)])];
  const north = [unit([box(0, 3, 6, 6), box(2, 3, 4, 4).reverse()])];
  const point: [number, number] = [1 / 10_000, 1 / 10_000];
  const pieces = footprintAt([south, north], point);
  expect(pieces.map(piece => piece.polygon)).toEqual([south[0], north[0]]);

  const grown = pieces.map(piece => expandPiece(piece, .6));
  const lit = (x: number, y: number) => grown.some(polygon => polygonContains(polygon, [x / 10_000, y / 10_000]));
  for (let y = 2.2; y < 3.9; y += .05) expect(lit(3, y), `courtyard at ${y}`).toBe(false);
  for (let y = .1; y < 6; y += .1) expect(lit(1, y), `wing at ${y}`).toBe(true);
  expect(lit(-.04, 1)).toBe(true);
  expect(lit(-.08, 1)).toBe(false);
  expect(lit(22, 1)).toBe(false);
});

test('walls move outward and courtyard walls inward, in either winding', async () => {
  const square = [[0, 0], [.001, 0], [.001, .001], [0, .001], [0, 0]];
  const width = (ring: number[][]) => Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0]));
  expect(width(expandRing(square, 1.1132))).toBeCloseTo(.00102, 8);
  expect(width(expandRing([...square].reverse(), 1.1132))).toBeCloseTo(.00102, 8);
  expect(width(expandRing(square, 1.1132, true))).toBeCloseTo(.00098, 8);
});
