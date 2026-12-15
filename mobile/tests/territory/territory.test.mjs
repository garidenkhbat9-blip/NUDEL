import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/territory/cells";
      export * from "./src/territory/territory-storage-core";
      export * from "./src/territory/map-territory-payload";
      export * from "./src/territory/text-decoder-polyfill";
      export { RUN_DATABASE_SCHEMA, createRun, completeRun } from "./src/location/run-storage-core";
      export { cellToParent, getResolution, gridDistance, isValidCell, latLngToCell } from "h3-js";
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  MAX_GAP_FILL_CELLS,
  RUN_DATABASE_SCHEMA,
  TERRITORY_DATABASE_SCHEMA,
  TERRITORY_RESOLUTION,
  captureRunTerritory,
  completeRun,
  createMapTerritoryPayload,
  createRun,
  decodeUtf16Le,
  getResolution,
  getRunTerritory,
  gridDistance,
  installTextDecoderPolyfill,
  isValidCell,
  latLngToCell,
  routeToCells,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

class TestDatabase {
  constructor(database = new DatabaseSync(':memory:')) {
    this.database = database;
    this.transactionQueue = Promise.resolve();
  }
  async execAsync(sql) { this.database.exec(sql); }
  async runAsync(sql, ...params) {
    return { changes: Number(this.database.prepare(sql).run(...params).changes) };
  }
  async getFirstAsync(sql, ...params) { return this.database.prepare(sql).get(...params) ?? null; }
  async getAllAsync(sql, ...params) { return this.database.prepare(sql).all(...params); }
  async withExclusiveTransactionAsync(callback) {
    const transaction = this.transactionQueue.then(async () => {
      this.database.exec('BEGIN IMMEDIATE');
      try {
        await callback(this);
        this.database.exec('COMMIT');
      } catch (error) {
        this.database.exec('ROLLBACK');
        throw error;
      }
    });
    this.transactionQueue = transaction.catch(() => {});
    return transaction;
  }
}

// Sükhbaatar Square, Ulaanbaatar.
const START = { latitude: 47.9189, longitude: 106.9176 };
/** A straight eastward line of points, `step` degrees of longitude apart. */
const line = (count, step, from = START) => Array.from({ length: count }, (_, index) => ({
  latitude: from.latitude, longitude: from.longitude + index * step,
}));

async function databaseWithSchema() {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);
  return database;
}

async function completedRun(database, id, points, startedAt = 1_000_000) {
  await createRun(database, id, startedAt);
  points.forEach((point, index) => database.database.prepare(
    'INSERT INTO route_points (run_id, latitude, longitude, accuracy, timestamp) VALUES (?, ?, ?, ?, ?)',
  ).run(id, point.latitude, point.longitude, 5, startedAt + (index + 1) * 1000));
  assert.equal(await completeRun(database, id, startedAt + 600_000), true);
}

// ── routeToCells ───────────────────────────────────────────────────────────────

test('the territory resolution is one constant, 10', () => {
  assert.equal(TERRITORY_RESOLUTION, 10);
  const [cell] = routeToCells([START]);
  assert.ok(isValidCell(cell));
  assert.equal(getResolution(cell), 10);
  assert.equal(cell, latLngToCell(START.latitude, START.longitude, 10));
});

test('an empty route has no cells, and a route inside one cell has one', () => {
  assert.deepEqual(routeToCells([]), []);
  assert.equal(routeToCells(line(5, 0.00001)).length, 1);
});

test('cells skipped between two distant points are filled in, so the path is contiguous', () => {
  // Two points ~1.5 km apart: many cells between them.
  const cells = routeToCells([START, { ...START, longitude: START.longitude + 0.02 }]);
  const distance = gridDistance(cells[0], cells[cells.length - 1]);
  assert.ok(distance > 5, `expected a real gap, got ${distance}`);
  assert.equal(cells.length, distance + 1);
  for (let index = 1; index < cells.length; index += 1) {
    assert.equal(gridDistance(cells[index - 1], cells[index]), 1, `cells ${index - 1} and ${index} are not neighbours`);
  }
});

test('a sparsely sampled route is still one contiguous chain with the same ends', () => {
  const route = line(201, 0.0001);
  const dense = routeToCells(route);
  const sparse = routeToCells(route.filter((_, index) => index % 25 === 0));
  assert.equal(sparse[0], dense[0]);
  assert.equal(sparse[sparse.length - 1], dense[dense.length - 1]);
  for (let index = 1; index < sparse.length; index += 1) {
    assert.equal(gridDistance(sparse[index - 1], sparse[index]), 1);
  }
});

test('cells are unique and kept in the order first entered', () => {
  const out = line(30, 0.0005);
  const cells = routeToCells([...out, ...out.slice().reverse()]);
  assert.equal(new Set(cells).size, cells.length);
  assert.deepEqual(cells, routeToCells(out));
});

test('invalid points are skipped without breaking the path', () => {
  const cells = routeToCells([
    START,
    { latitude: Number.NaN, longitude: 106.9 },
    { latitude: 120, longitude: 106.9 },
    { latitude: START.latitude, longitude: Infinity },
  ]);
  assert.deepEqual(cells, routeToCells([START]));
});

test('a teleport wider than the fill limit is not filled in', () => {
  const far = { latitude: START.latitude, longitude: START.longitude + 1 }; // ~75 km
  const near = routeToCells([START]);
  const cells = routeToCells([START, far]);
  assert.ok(gridDistance(near[0], latLngToCell(far.latitude, far.longitude, 10)) > MAX_GAP_FILL_CELLS);
  assert.deepEqual(cells, [near[0], latLngToCell(far.latitude, far.longitude, 10)]);
});

test('the input route is not changed', () => {
  const route = line(10, 0.001);
  const copy = structuredClone(route);
  routeToCells(route);
  assert.deepEqual(route, copy);
});

// ── storage ────────────────────────────────────────────────────────────────────

test('the migration only adds tables and keeps existing runs', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await completedRun(database, 'old-run', line(3, 0.001));
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);

  const run = await database.getFirstAsync('SELECT * FROM runs WHERE id = ?', 'old-run');
  assert.equal(run.status, 'completed');
  assert.equal((await database.getAllAsync('SELECT * FROM route_points')).length, 3);
  const columns = (await database.getAllAsync('PRAGMA table_info(territory_cells_local)')).map(column => column.name);
  assert.deepEqual(columns, ['h3', 'first_captured_at', 'last_captured_at', 'capture_count']);
  // A run from before territory existed has no capture until one is made.
  assert.equal(await getRunTerritory(database, 'old-run'), null);
});

test('a completed run captures every cell of its route as new', async () => {
  const database = await databaseWithSchema();
  const route = line(40, 0.0005);
  await completedRun(database, 'run-1', route);

  const territory = await captureRunTerritory(database, 'run-1');
  assert.deepEqual(territory.cells, routeToCells(route));
  assert.deepEqual(territory.fresh, territory.cells);
  assert.equal(territory.total, territory.cells.length);

  const rows = await database.getAllAsync('SELECT * FROM territory_cells_local');
  assert.equal(rows.length, territory.cells.length);
  for (const row of rows) {
    assert.equal(row.capture_count, 1);
    assert.equal(row.first_captured_at, 1_600_000);
    assert.equal(row.last_captured_at, 1_600_000);
  }
});

test('capturing the same run again counts nothing twice', async () => {
  const database = await databaseWithSchema();
  await completedRun(database, 'run-1', line(20, 0.0005));
  const first = await captureRunTerritory(database, 'run-1');
  const second = await captureRunTerritory(database, 'run-1');
  assert.deepEqual(second, first);
  const counts = await database.getAllAsync('SELECT capture_count FROM territory_cells_local');
  assert.ok(counts.every(row => row.capture_count === 1));
  assert.deepEqual(await getRunTerritory(database, 'run-1'), first);
});

test('a second run over known ground only counts the cells it newly reaches', async () => {
  const database = await databaseWithSchema();
  await completedRun(database, 'run-1', line(20, 0.0005), 1_000_000);
  const first = await captureRunTerritory(database, 'run-1');

  // Same start, twice as far.
  await completedRun(database, 'run-2', line(40, 0.0005), 2_000_000);
  const second = await captureRunTerritory(database, 'run-2');
  const known = new Set(first.cells);
  assert.deepEqual(second.fresh, second.cells.filter(cell => !known.has(cell)));
  assert.ok(second.fresh.length > 0);
  assert.equal(second.total, new Set([...first.cells, ...second.cells]).size);

  const revisited = await database.getFirstAsync('SELECT * FROM territory_cells_local WHERE h3 = ?', first.cells[0]);
  assert.equal(revisited.capture_count, 2);
  assert.equal(revisited.first_captured_at, 1_600_000);
  assert.equal(revisited.last_captured_at, 2_600_000);
});

test('active, interrupted and unknown runs are not captured', async () => {
  const database = await databaseWithSchema();
  await createRun(database, 'active', 1_000);
  assert.equal(await captureRunTerritory(database, 'active'), null);
  assert.equal(await captureRunTerritory(database, 'missing'), null);
  database.database.exec("UPDATE runs SET status = 'interrupted' WHERE id = 'active'");
  assert.equal(await captureRunTerritory(database, 'active'), null);
  assert.equal((await database.getAllAsync('SELECT * FROM territory_cells_local')).length, 0);
});

test('a completed run without route points captures nothing but is recorded', async () => {
  const database = await databaseWithSchema();
  await completedRun(database, 'empty', []);
  const territory = await captureRunTerritory(database, 'empty');
  assert.deepEqual(territory, { runId: 'empty', cells: [], fresh: [], total: 0 });
});

// ── map payload ────────────────────────────────────────────────────────────────

test('the map territory message has the version 1 shape and copies its arrays', () => {
  const cells = ['8a2a1072b59ffff', '8a2a1072b597fff'];
  const fresh = ['8a2a1072b597fff'];
  const payload = createMapTerritoryPayload({ cells, fresh });
  assert.deepEqual(payload, { type: 'nudel.territory', version: 1, cells, fresh });
  assert.notEqual(payload.cells, cells);
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), payload);
});

// ── TextDecoder polyfill ───────────────────────────────────────────────────────

/** Like Hermes: a TextDecoder that only accepts UTF-8. */
class Utf8OnlyDecoder {
  constructor(label = 'utf-8') {
    if (!['utf-8', 'utf8'].includes(String(label).toLowerCase())) throw new RangeError(`Unknown encoding: ${label}`);
    this.encoding = 'utf-8'; this.fatal = false; this.ignoreBOM = false;
  }
  decode(input) { return new TextDecoder().decode(input); }
}

test('the polyfill wraps a UTF-8-only TextDecoder and decodes UTF-16LE by hand', () => {
  const target = { TextDecoder: Utf8OnlyDecoder };
  assert.equal(installTextDecoderPolyfill(target), true);
  const utf16 = new target.TextDecoder('utf-16le');
  assert.equal(utf16.encoding, 'utf-16le');
  assert.equal(utf16.decode(Buffer.from('Нудел H3 🏃', 'utf16le')), 'Нудел H3 🏃');
  const utf8 = new target.TextDecoder('utf-8');
  assert.equal(utf8.decode(Buffer.from('Нудел', 'utf8')), 'Нудел');
  // A label the native one rejects is still rejected.
  assert.throws(() => new target.TextDecoder('latin1'), RangeError);
});

test('the polyfill leaves a full or a missing TextDecoder alone', () => {
  const full = { TextDecoder };
  assert.equal(installTextDecoderPolyfill(full), false);
  assert.equal(full.TextDecoder, TextDecoder);
  assert.equal(installTextDecoderPolyfill({}), false);
});

test('UTF-16LE decoding handles views, odd lengths and long input', () => {
  const bytes = Buffer.from('ab', 'utf16le');
  assert.equal(decodeUtf16Le(new Uint8Array([0, ...bytes, 0]).subarray(1, 5)), 'ab');
  assert.equal(decodeUtf16Le(new Uint8Array([0x61, 0, 0x62])), 'a');
  assert.equal(decodeUtf16Le(undefined), '');
  const long = 'Улаанбаатар'.repeat(5000);
  assert.equal(decodeUtf16Le(Buffer.from(long, 'utf16le')), long);
});
