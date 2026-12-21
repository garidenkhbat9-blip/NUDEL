import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/territory/remote-cells";
      export { createMapTerritoryPayload } from "./src/territory/map-territory-payload";
      export { gridDisk, latLngToCell, cellToLatLng } from "h3-js";
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  MAX_MESSAGE_CELLS,
  REMOTE_CACHE_MS,
  cellsInBounds,
  containsBounds,
  createMapTerritoryPayload,
  createRemoteCellsLoader,
  expandBounds,
  gridDisk,
  latLngToCell,
  limitTerritory,
  mergeTerritory,
  parseServerCells,
  parseViewportMessage,
  sameTerritory,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const disjoint = (a, b) => { const set = new Set(a); return b.every(cell => !set.has(cell)); };
const viewport = (zoom = 16) => ({ west: 106.91, south: 47.91, east: 106.92, north: 47.92, zoom });
const silent = () => {};

/** A fetch whose answers are released by hand, in any order. */
function manualFetch() {
  const calls = [];
  const fetchCells = bounds => new Promise((resolve, reject) => calls.push({ bounds, resolve, reject }));
  return { calls, fetchCells };
}

// ── mergeTerritory ─────────────────────────────────────────────────────────────

test('mergeTerritory: cells and others never share a cell', () => {
  const server = [
    { id: 'a', visited_by_me: true },
    { id: 'b', visited_by_me: false },
    { id: 'c', visited_by_me: false },
    { id: 'd', visited_by_me: true },
  ];
  const merged = mergeTerritory(server, ['c', 'e'], []);
  assert.deepEqual(new Set(merged.cells), new Set(['a', 'd', 'c', 'e']));
  assert.deepEqual(merged.others, ['b']);
  assert.ok(disjoint(merged.cells, merged.others));
});

test('mergeTerritory: a local cell the server calls visited_by_me=false is still yours', () => {
  // A run not yet synced: the server only knows the cell from someone else.
  const merged = mergeTerritory([{ id: 'x', visited_by_me: false }], ['x'], ['x']);
  assert.deepEqual(merged, { cells: ['x'], others: [], fresh: ['x'] });
});

test('mergeTerritory: duplicates collapse, fresh stays a subset of cells', () => {
  const server = [
    { id: 'a', visited_by_me: true }, { id: 'a', visited_by_me: true },
    { id: 'b', visited_by_me: false }, { id: 'b', visited_by_me: false },
  ];
  const merged = mergeTerritory(server, ['a', 'a', 'c', 'c'], ['c', 'c', 'zz', 'b']);
  assert.deepEqual(merged.cells.toSorted(), ['a', 'c']);
  assert.deepEqual(merged.others, ['b']);
  assert.deepEqual(merged.fresh, ['c']);
});

test('mergeTerritory: empty inputs give empty lists', () => {
  assert.deepEqual(mergeTerritory([], [], []), { cells: [], others: [], fresh: [] });
  assert.deepEqual(mergeTerritory([], []), { cells: [], others: [], fresh: [] });
});

test('limitTerritory keeps at most 8000 cells in a message, your own first', () => {
  const cells = Array.from({ length: 7000 }, (_, i) => `m${i}`);
  const others = Array.from({ length: 3000 }, (_, i) => `o${i}`);
  const limited = limitTerritory({ cells, others, fresh: ['m1', 'm6999'] });
  assert.equal(MAX_MESSAGE_CELLS, 8000);
  assert.equal(limited.cells.length + limited.others.length, 8000);
  assert.equal(limited.cells.length, 7000);
  const tooMany = limitTerritory({ cells: [...cells, ...others], others: ['o'], fresh: ['m1', 'o2999'] });
  assert.equal(tooMany.cells.length, 8000);
  assert.deepEqual(tooMany.others, []);
  assert.deepEqual(tooMany.fresh, ['m1']);
  const small = { cells: ['a'], others: ['b'], fresh: [] };
  assert.equal(limitTerritory(small), small);
});

test('the map payload adds others only when given', () => {
  assert.deepEqual(createMapTerritoryPayload({ cells: ['a'], fresh: [] }), { type: 'nudel.territory', version: 1, cells: ['a'], fresh: [] });
  assert.deepEqual(createMapTerritoryPayload({ cells: ['a'], fresh: [], others: ['b'] }),
    { type: 'nudel.territory', version: 1, cells: ['a'], fresh: [], others: ['b'] });
  assert.ok(sameTerritory({ cells: ['a'], others: ['b'], fresh: [] }, { cells: ['a'], others: ['b'], fresh: [] }));
  assert.ok(!sameTerritory({ cells: ['a'], others: ['b'], fresh: [] }, { cells: ['a'], others: [], fresh: [] }));
});

// ── viewport message ──────────────────────────────────────────────────────────

test('a valid viewport message is read', () => {
  assert.deepEqual(parseViewportMessage({ type: 'nudel.viewport', version: 1, ...viewport(15.5) }), viewport(15.5));
});

test('invalid viewport messages are skipped', () => {
  const good = { type: 'nudel.viewport', version: 1, ...viewport() };
  for (const bad of [
    null, undefined, 'text', 42, {},
    { ...good, type: 'nudel.location' },
    { ...good, version: 2 },
    { ...good, west: '106.91' },
    { ...good, zoom: Number.NaN },
    { ...good, north: Infinity },
    { ...good, west: 106.93 },          // west > east
    { ...good, east: good.west },       // zero width
    { ...good, south: 47.93 },          // south > north
    { ...good, zoom: -1 },
    { ...good, zoom: 22.5 },
    { ...good, west: -181 },
    { ...good, north: 91 },
    { ...good, zoom: undefined },
  ]) assert.equal(parseViewportMessage(bad), null, JSON.stringify(bad));
  assert.ok(parseViewportMessage({ ...good, zoom: 0 }));
  assert.ok(parseViewportMessage({ ...good, zoom: 22 }));
});

test('server rows are checked', () => {
  const cell = latLngToCell(47.9189, 106.9176, 12);
  assert.deepEqual(parseServerCells(null), []);
  assert.deepEqual(parseServerCells([{ id: cell, visited_by_me: true }, { id: 'x', visited_by_me: true },
    { id: cell, visited_by_me: 'yes' }, null]), [{ id: cell, visited_by_me: true }]);
});

// ── bounds ────────────────────────────────────────────────────────────────────

test('bounds grow about 10% a side; local cells are picked by their centre', () => {
  const grown = expandBounds(viewport());
  assert.ok(Math.abs(grown.west - 106.909) < 1e-9 && Math.abs(grown.north - 47.921) < 1e-9);
  assert.ok(containsBounds(grown, viewport()));
  assert.ok(!containsBounds(viewport(), grown));
  const inside = latLngToCell(47.915, 106.915, 12);
  const outside = latLngToCell(47.95, 106.95, 12);
  assert.deepEqual(cellsInBounds([inside, outside, 'garbage'], viewport()), [inside]);
});

// ── loader ────────────────────────────────────────────────────────────────────

test('below zoom 15 the server is not called and others are empty', async () => {
  let calls = 0;
  const loader = createRemoteCellsLoader({ fetchCells: async () => { calls += 1; return []; }, log: silent });
  const result = await loader.load(viewport(14.99));
  assert.equal(calls, 0);
  assert.equal(result.source, 'zoomed-out');
  assert.deepEqual(result.server, []);
});

test('an older answer is dropped; the latest request wins', async () => {
  const { calls, fetchCells } = manualFetch();
  const loader = createRemoteCellsLoader({ fetchCells, log: silent });
  const first = loader.load(viewport());
  const second = loader.load({ west: 107.0, south: 48.0, east: 107.01, north: 48.01, zoom: 16 });
  assert.equal(calls.length, 2);
  // The newer answer arrives first, then the older one.
  calls[1].resolve([{ id: 'new', visited_by_me: false }]);
  calls[0].resolve([{ id: 'old', visited_by_me: false }]);
  assert.equal(await first, null);
  assert.deepEqual((await second).server, [{ id: 'new', visited_by_me: false }]);
  // A failure of an old request is dropped too.
  const third = loader.load(viewport(17));
  const fourth = loader.load({ ...viewport(17), west: 106.0 });
  calls[2].reject(new Error('late'));
  calls[3].resolve([]);
  assert.equal(await third, null);
  assert.equal((await fourth).source, 'server');
});

test('a viewport inside the cached area does not call the server for 60 s', async () => {
  let clock = 1_000;
  let calls = 0;
  const loader = createRemoteCellsLoader({
    fetchCells: async bounds => { calls += 1; return [{ id: `c${calls}`, visited_by_me: false, bounds }]; },
    now: () => clock, log: silent,
  });
  await loader.load(viewport());
  assert.equal(calls, 1);
  // A small pan stays inside the 10% margin.
  const panned = { west: 106.9105, south: 47.9105, east: 106.9205, north: 47.9205, zoom: 16.2 };
  assert.equal((await loader.load(panned)).source, 'cache');
  assert.equal(calls, 1);
  // Outside the cached area: asked again.
  await loader.load({ ...viewport(), west: 106.95, east: 106.96 });
  assert.equal(calls, 2);
  // After 60 s the same area is asked again.
  clock += REMOTE_CACHE_MS;
  assert.ok(loader.isStale());
  await loader.load({ ...viewport(), west: 106.95, east: 106.96 });
  assert.equal(calls, 3);
  // Invalidated after a sync: asked again at once.
  loader.invalidate();
  await loader.load({ ...viewport(), west: 106.95, east: 106.96 });
  assert.equal(calls, 4);
});

test('while recording the server is never called; a cached area is reused', async () => {
  let clock = 0;
  let calls = 0;
  const loader = createRemoteCellsLoader({
    fetchCells: async () => { calls += 1; return [{ id: 'o', visited_by_me: false }]; }, now: () => clock, log: silent,
  });
  const cold = await loader.load(viewport(), { recording: true });
  assert.equal(cold.source, 'recording');
  assert.deepEqual(cold.server, []);
  await loader.load(viewport());
  clock += REMOTE_CACHE_MS * 5;
  const warm = await loader.load(viewport(), { recording: true });
  assert.equal(warm.source, 'cache');
  assert.equal(calls, 1);
});

test('failures give empty others, are logged, and the next viewport tries again', async () => {
  const logs = [];
  let fail = true;
  let calls = 0;
  const loader = createRemoteCellsLoader({
    fetchCells: async () => { calls += 1; if (fail) throw new Error('Network request failed'); return []; },
    log: message => logs.push(message),
  });
  const failed = await loader.load(viewport());
  assert.equal(failed.source, 'failed');
  assert.deepEqual(failed.server, []);
  assert.match(logs[0], /Network request failed/);
  fail = false;
  assert.equal((await loader.load(viewport())).source, 'server');
  assert.equal(calls, 2);
});

test('end to end: a local cell next to others never overlaps them', async () => {
  const centre = latLngToCell(47.9189, 106.9176, 12);
  const ring = gridDisk(centre, 2);
  const server = ring.map((id, i) => ({ id, visited_by_me: i % 3 === 0 }));
  const local = gridDisk(centre, 1);
  const loader = createRemoteCellsLoader({ fetchCells: async () => server, log: silent });
  const view = { west: 106.915, south: 47.917, east: 106.92, north: 47.921, zoom: 17 };
  const result = await loader.load(view);
  const merged = mergeTerritory(result.server, cellsInBounds(local, result.bounds), [centre]);
  assert.ok(disjoint(merged.cells, merged.others));
  for (const cell of local) assert.ok(merged.cells.includes(cell));
  assert.deepEqual(merged.fresh, [centre]);
});
