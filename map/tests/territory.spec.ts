import { test, expect } from '@playwright/test';
import { gridDisk, latLngToCell } from 'h3-js';

test('territory message draws mint cells under roads and buildings and glows fresh cells gold', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isStyleLoaded()), { timeout: 30_000 }).toBe(true);

  const cells = gridDisk(latLngToCell(47.9189, 106.9176, 12), 1);
  const fresh = cells.slice(0, 2);
  await page.evaluate(({ cells, fresh }) => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.territory', version: 1, cells, fresh,
    }) }));
  }, { cells, fresh });

  const state = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const ids = map.getStyle().layers.map(layer => layer.id);
    const source = map.getSource('nudel-territory') as any;
    return {
      ids,
      features: source ? (await source.getData()).features.length : 0,
      freshOpacity: map.getLayer('nudel-territory-fresh-fill') ? map.getPaintProperty('nudel-territory-fresh-fill', 'fill-opacity') : null,
      fillColor: map.getLayer('nudel-territory-fill') ? map.getPaintProperty('nudel-territory-fill', 'fill-color') : null,
    };
  });
  await expect.poll(async () => (await state()).features).toBe(cells.length);
  const first = await state();
  expect(first.fillColor).toBe('#70E4C4');
  expect(first.freshOpacity).toBeGreaterThan(.3);
  // Under the first road layer, and therefore under buildings, route and marker.
  const fill = first.ids.indexOf('nudel-territory-fill');
  const firstRoad = first.ids.findIndex(id => /^(tunnel|road)_/.test(id));
  expect(fill).toBeLessThan(firstRoad);
  for (const id of ['runub-building-base', 'nudel-recorded-route-line', 'nudel-current-location']) {
    const index = first.ids.indexOf(id);
    if (index >= 0) expect(fill).toBeLessThan(index);
  }
  await page.screenshot({ path: 'test-results/territory/fresh-glow.png' });

  // After two seconds the gold has gone and only mint remains.
  await expect.poll(async () => (await state()).freshOpacity, { timeout: 4000 }).toBe(0);
  await page.screenshot({ path: 'test-results/territory/settled.png' });

  // Invalid cells are ignored; other bridge messages still work.
  await page.evaluate(() => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.territory', version: 1, cells: ['not-a-cell'], fresh: [],
    }) }));
  });
  expect((await state()).features).toBe(cells.length);

  // Survives a style reload (Day ↔ Night) and keeps its layer order.
  await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.setStyle('/styles/night.json');
  });
  await expect.poll(async () => (await state()).features, { timeout: 20_000 }).toBe(cells.length);
  for (const [buttons, name] of [[['#time-night'], 'neon-night'], [['#time-day'], 'neon-day']] as const) {
    await page.evaluate(ids => ids.forEach(id => document.querySelector<HTMLButtonElement>(id)!.click()), [...buttons]);
    await expect.poll(async () => (await state()).features, { timeout: 20_000 }).toBe(cells.length);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/territory/${name}.png` });
  }
  expect(errors).toEqual([]);
});

async function openMap(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    (window as any).ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isStyleLoaded()), { timeout: 30_000 }).toBe(true);
}

async function sendTerritory(page: import('@playwright/test').Page, cells: string[]) {
  await page.evaluate(cells => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.territory', version: 1, cells, fresh: [],
    }) }));
  }, cells);
  await expect.poll(() => page.evaluate(async () => {
    const source = (await import('/src/main.ts')).map.getSource('nudel-territory') as any;
    return source ? (await source.getData()).features.length : 0;
  }), { timeout: 20_000 }).toBe(cells.length);
}

/** Rendered territory features at a zoom, centred on the cells, once the map is idle. */
function renderedAt(page: import('@playwright/test').Page, zoom: number) {
  return page.evaluate(async zoom => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.9176, 47.9189], zoom });
    await new Promise(resolve => map.once('idle', resolve));
    return map.queryRenderedFeatures({ layers: ['nudel-territory-fill'] }).length;
  }, zoom);
}

test('res 12 cells are hidden below zoom 15 and drawn with a 0.5px border from zoom 15', async ({ page }) => {
  await openMap(page);
  await sendTerritory(page, gridDisk(latLngToCell(47.9189, 106.9176, 12), 3));
  const layers = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    return ['nudel-territory-fill', 'nudel-territory-line', 'nudel-territory-fresh-fill', 'nudel-territory-fresh-line']
      .map(id => ({ id, minzoom: map.getLayer(id)!.minzoom, width: map.getLayer(id)!.type === 'line' ? map.getPaintProperty(id, 'line-width') : null }));
  });
  for (const layer of layers) {
    expect(layer.minzoom).toBe(15);
    if (layer.width !== null) expect(layer.width).toBe(.5);
  }
  expect(await renderedAt(page, 14.5)).toBe(0);
  expect(await renderedAt(page, 16)).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/territory/res12-z16.png' });
});

test('5,000 territory cells do not slow pan and zoom down', async ({ page }) => {
  await openMap(page);
  const cells = gridDisk(latLngToCell(47.9189, 106.9176, 12), 41).slice(0, 5000);

  /** Pans and zooms between 15 and 17.5 and returns frame intervals in ms. */
  const motion = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.9176, 47.9189], zoom: 16 });
    await new Promise(resolve => map.once('idle', resolve));
    const frames: number[] = [];
    let last = performance.now();
    let running = true;
    const tick = (now: number) => { frames.push(now - last); last = now; if (running) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const go = (options: object) => new Promise(resolve => { map.once('moveend', resolve); map.easeTo({ duration: 1200, ...options }); });
    await go({ center: [106.9236, 47.9189] });
    await go({ zoom: 17.5 });
    await go({ center: [106.9136, 47.9219], zoom: 15 });
    await go({ center: [106.9176, 47.9189], zoom: 16 });
    running = false;
    return frames.slice(2);
  });
  const summary = (frames: number[]) => {
    const sorted = [...frames].sort((a, b) => a - b);
    return { frames: frames.length, median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.floor(sorted.length * .95)], worst: sorted[sorted.length - 1] };
  };

  await motion(); // warm the tile cache so both runs load the same tiles
  const without = summary(await motion());
  await sendTerritory(page, cells);
  const withCells = summary(await motion());
  console.log('[territory perf] without', without, 'with 5000', withCells);

  // Comparable to the same motion without territory: no long stalls.
  expect(withCells.p95).toBeLessThan(without.p95 * 1.5 + 8);
  expect(withCells.worst).toBeLessThan(Math.max(250, without.worst * 2));
});

test('viewport goes to the app only after the handshake, at once, then debounced on moveend', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const posted: any[] = [];
    (window as any).__posted = posted;
    (window as any).ReactNativeWebView = { postMessage: (data: string) => posted.push({ at: performance.now(), ...JSON.parse(data) }) };
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await import('/src/main.ts')).map.isStyleLoaded()), { timeout: 30_000 }).toBe(true);
  const viewports = () => page.evaluate(() => (window as any).__posted.filter((m: any) => m.type === 'nudel.viewport'));
  const jump = (center: [number, number], zoom: number) => page.evaluate(async ({ center, zoom }) => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center, zoom });
  }, { center, zoom });

  // The map already said it is ready; moving before the host answers sends nothing.
  expect(await page.evaluate(() => (window as any).__posted.some((m: any) => m.type === 'nudel.location.ready'))).toBe(true);
  await jump([106.92, 47.92], 15);
  await page.waitForTimeout(700);
  expect(await viewports()).toEqual([]);

  // The host's first message completes the handshake: one viewport, straight away.
  const handshakeAt = await page.evaluate(() => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.location', version: 1, status: 'inactive',
    }) }));
    return performance.now();
  });
  const [initial] = await viewports();
  expect(initial).toBeTruthy();
  expect(initial.at - handshakeAt).toBeLessThan(50);
  expect(initial.version).toBe(1);
  expect(initial.zoom).toBeCloseTo(15, 1);
  expect(initial.west).toBeLessThan(106.92);
  expect(initial.east).toBeGreaterThan(106.92);
  expect(initial.south).toBeLessThan(47.92);
  expect(initial.north).toBeGreaterThan(47.92);
  expect(Object.keys(initial).sort()).toEqual(['at', 'east', 'north', 'south', 'type', 'version', 'west', 'zoom']);

  // Five quick moves (each a moveend) become one message, 400 ms after the last.
  // Timed inside the page: each move is 100 ms after the previous one.
  const { lastMove, moveends, during } = await page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    let moveends = 0;
    const count = () => { moveends += 1; };
    map.on('moveend', count);
    let lastMove = 0;
    for (let i = 1; i <= 5; i += 1) {
      map.jumpTo({ center: [106.92 + i * .001, 47.92], zoom: 15 + i * .2 });
      lastMove = performance.now();
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await new Promise(resolve => setTimeout(resolve, 250));
    map.off('moveend', count);
    const during = (window as any).__posted.filter((m: any) => m.type === 'nudel.viewport').length;
    return { lastMove, moveends, during };
  });
  expect(moveends).toBe(5);
  expect(during).toBe(1);
  await expect.poll(async () => (await viewports()).length, { timeout: 2000 }).toBe(2);
  const settled = (await viewports())[1];
  expect(settled.at - lastMove).toBeGreaterThanOrEqual(390);
  expect(settled.zoom).toBeCloseTo(16, 1);
  await page.waitForTimeout(800);
  expect(await viewports()).toHaveLength(2);

  // Further host messages do not repeat the handshake viewport.
  await page.evaluate(() => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
      type: 'nudel.location', version: 1, status: 'inactive',
    }) }));
  });
  await page.waitForTimeout(200);
  expect(await viewports()).toHaveLength(2);
});

test('others draw as a coral layer under your mint cells; messages without others still work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openMap(page);
  const mine = gridDisk(latLngToCell(47.9189, 106.9176, 12), 1);
  const ring = gridDisk(latLngToCell(47.9189, 106.9176, 12), 3);
  const others = ring.slice(0, 30); // overlaps some of mine
  const expectedOthers = others.filter(cell => !mine.includes(cell)).length;
  const send = (payload: object) => page.evaluate(payload => {
    document.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'nudel.territory', version: 1, ...payload }) }));
  }, payload);
  const state = () => page.evaluate(async () => {
    const { map } = await import('/src/main.ts');
    const count = async (id: string) => { const source = map.getSource(id) as any; return source ? (await source.getData()).features.length : 0; };
    const ids = map.getStyle().layers.map(layer => layer.id);
    const paint = (id: string, key: string) => map.getLayer(id) ? map.getPaintProperty(id, key as any) : null;
    return {
      mine: await count('nudel-territory'), others: await count('nudel-territory-others'),
      othersFill: ids.indexOf('nudel-territory-others-fill'), othersLine: ids.indexOf('nudel-territory-others-line'),
      mineFill: ids.indexOf('nudel-territory-fill'),
      color: paint('nudel-territory-others-fill', 'fill-color'), opacity: paint('nudel-territory-others-fill', 'fill-opacity'),
      lineColor: paint('nudel-territory-others-line', 'line-color'), lineWidth: paint('nudel-territory-others-line', 'line-width'),
      minzoom: map.getLayer('nudel-territory-others-fill')?.minzoom,
    };
  });

  // Others alone, before you own anything.
  await send({ cells: [], fresh: [], others });
  await expect.poll(async () => (await state()).others, { timeout: 20_000 }).toBe(others.length);

  await send({ cells: mine, fresh: [], others });
  await expect.poll(async () => (await state()).mine, { timeout: 20_000 }).toBe(mine.length);
  const s = await state();
  expect(s.others).toBe(expectedOthers);
  expect(s.color).toBe('#F6BF9F');
  expect(s.opacity).toBe(.22);
  expect(s.lineColor).toBe('#F6BF9F');
  expect(s.lineWidth).toBe(.5);
  expect(s.minzoom).toBe(15);
  expect(s.othersFill).toBeGreaterThanOrEqual(0);
  expect(s.othersLine).toBeLessThan(s.mineFill);

  // Hidden below zoom 15, drawn from 15.
  const rendered = (zoom: number) => page.evaluate(async zoom => {
    const { map } = await import('/src/main.ts');
    map.jumpTo({ center: [106.9176, 47.9189], zoom });
    await new Promise(resolve => map.once('idle', resolve));
    return map.queryRenderedFeatures({ layers: ['nudel-territory-others-fill'] }).length;
  }, zoom);
  expect(await rendered(14.5)).toBe(0);
  expect(await rendered(16.5)).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/territory/others-z16.png' });

  // An older app's message (no `others`) updates your cells and keeps others.
  const more = gridDisk(latLngToCell(47.9189, 106.9176, 12), 2);
  await send({ cells: more, fresh: [] });
  await expect.poll(async () => (await state()).mine, { timeout: 20_000 }).toBe(more.length);
  expect((await state()).others).toBe(others.filter(cell => !more.includes(cell)).length);

  // Invalid others are rejected as a whole message; an empty list clears them.
  await send({ cells: more, fresh: [], others: ['nope'] });
  await page.waitForTimeout(300);
  expect((await state()).others).toBe(others.filter(cell => !more.includes(cell)).length);
  await send({ cells: more, fresh: [], others: [] });
  await expect.poll(async () => (await state()).others).toBe(0);

  // Survives a style reload, still under your cells.
  await send({ cells: more, fresh: [], others });
  await page.evaluate(async () => (await import('/src/main.ts')).map.setStyle('/styles/night.json'));
  await expect.poll(async () => (await state()).others, { timeout: 20_000 }).toBeGreaterThan(0);
  const night = await state();
  expect(night.othersLine).toBeLessThan(night.mineFill);
  expect(errors).toEqual([]);
});
