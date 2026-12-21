import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/sync/activity-sync-core";
      export { TERRITORY_DATABASE_SCHEMA, captureRunTerritory } from "./src/territory/territory-storage-core";
      export { RUN_DATABASE_SCHEMA, createRun, completeRun, interruptRun } from "./src/location/run-storage-core";
      export { TERRITORY_RESOLUTION, routeToCells } from "./src/territory/cells";
      export { cellToLatLng, latLngToCell } from "h3-js";
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  RUN_DATABASE_SCHEMA,
  TERRITORY_DATABASE_SCHEMA,
  TERRITORY_RESOLUTION,
  captureRunTerritory,
  cellToLatLng,
  latLngToCell,
  routeToActivityCells,
  routeToCells,
  completeRun,
  countSyncedRuns,
  createEnsureUserId,
  createRun,
  ensureSyncColumn,
  interruptRun,
  isNetworkError,
  listPendingActivities,
  markActivitiesSynced,
  routeToGeoJson,
  syncPendingActivities,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

class TestDatabase {
  constructor() {
    this.database = new DatabaseSync(':memory:');
    this.queue = Promise.resolve();
  }
  async execAsync(sql) { this.database.exec(sql); }
  async runAsync(sql, ...params) { return { changes: Number(this.database.prepare(sql).run(...params).changes) }; }
  async getFirstAsync(sql, ...params) { return this.database.prepare(sql).get(...params) ?? null; }
  async getAllAsync(sql, ...params) { return this.database.prepare(sql).all(...params); }
  async withExclusiveTransactionAsync(callback) {
    const transaction = this.queue.then(async () => {
      this.database.exec('BEGIN IMMEDIATE');
      try { await callback(this); this.database.exec('COMMIT'); } catch (error) { this.database.exec('ROLLBACK'); throw error; }
    });
    this.queue = transaction.catch(() => {});
    return transaction;
  }
}

async function freshDatabase() {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);
  await ensureSyncColumn(database);
  return database;
}

const T0 = Date.UTC(2026, 11, 1, 6, 0, 0);

async function addRoute(database, id, points) {
  for (const [index, [latitude, longitude]] of points.entries()) {
    await database.runAsync(
      'INSERT INTO route_points (run_id, latitude, longitude, accuracy, timestamp) VALUES (?, ?, ?, ?, ?)',
      id, latitude, longitude, 5, T0 + (index + 1) * 1000,
    );
  }
}

function storeFor(database) {
  return {
    listPending: () => listPendingActivities(database),
    markSynced: (ids, at) => markActivitiesSynced(database, ids, at),
  };
}

function recordingUploader() {
  const calls = [];
  const remote = new Map();
  const upload = async rows => {
    calls.push(rows.map(row => row.id));
    // Mirrors upsert(ignoreDuplicates): an existing id is left as it is.
    for (const row of rows) if (!remote.has(row.id)) remote.set(row.id, row);
    return { ok: true };
  };
  return { calls, remote, upload };
}

test('migration adds synced_at once and keeps existing runs', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);
  await createRun(database, 'old', T0);
  await completeRun(database, 'old', T0 + 60_000);

  await ensureSyncColumn(database);
  await ensureSyncColumn(database);

  const run = await database.getFirstAsync('SELECT * FROM runs WHERE id = ?', 'old');
  assert.equal(run.status, 'completed');
  assert.equal(run.duration, 60);
  assert.equal(run.synced_at, null);
});

test('GeoJSON is [lng, lat] and null below two points', () => {
  assert.equal(routeToGeoJson([]), null);
  assert.equal(routeToGeoJson([{ latitude: 47.9, longitude: 106.9 }]), null);
  assert.deepEqual(
    routeToGeoJson([{ latitude: 47.9, longitude: 106.9 }, { latitude: 47.91, longitude: 106.92 }]),
    { type: 'LineString', coordinates: [[106.9, 47.9], [106.92, 47.91]] },
  );
});

test('builds the activity row and never sends the active run', async () => {
  const database = await freshDatabase();
  await createRun(database, 'done', T0);
  await addRoute(database, 'done', [[47.9189, 106.9176], [47.9189, 106.9196], [47.9189, 106.9216]]);
  await database.runAsync('UPDATE runs SET distance = 301.5 WHERE id = ?', 'done');
  await completeRun(database, 'done', T0 + 600_000);
  const territory = await captureRunTerritory(database, 'done');
  await createRun(database, 'cut', T0 + 700_000);
  await interruptRun(database, 'cut', T0 + 760_000);
  await createRun(database, 'live', T0 + 800_000);

  const rows = await listPendingActivities(database);
  assert.deepEqual(rows.map(row => row.id), ['done', 'cut']);
  const [done, cut] = rows;
  assert.equal(done.mode, 'run');
  assert.equal(done.duration_seconds, 600);
  assert.equal(done.distance_meters, 301.5);
  assert.equal(done.started_at, new Date(T0).toISOString());
  assert.equal(done.ended_at, new Date(T0 + 600_000).toISOString());
  assert.deepEqual(done.route_geojson.coordinates[0], [106.9176, 47.9189]);
  assert.equal(done.cells_captured_count, territory.fresh.length);
  assert.ok(done.cells_captured_count > 0);
  assert.equal(cut.route_geojson, null);
  assert.equal(cut.cells_captured_count, 0);
});

test('sends each run once: a second sync uploads nothing', async () => {
  const database = await freshDatabase();
  await createRun(database, 'a', T0);
  await completeRun(database, 'a', T0 + 60_000);
  await createRun(database, 'b', T0 + 120_000);
  await completeRun(database, 'b', T0 + 180_000);
  const { calls, remote, upload } = recordingUploader();

  assert.deepEqual(await syncPendingActivities(storeFor(database), upload, () => T0 + 1), { state: 'synced', sent: 2 });
  assert.deepEqual(await syncPendingActivities(storeFor(database), upload, () => T0 + 2), { state: 'synced', sent: 0 });

  assert.deepEqual(calls, [['a', 'b']]);
  assert.equal(remote.size, 2);
  assert.equal(await countSyncedRuns(database), 2);
  const run = await database.getFirstAsync('SELECT synced_at FROM runs WHERE id = ?', 'a');
  assert.equal(run.synced_at, T0 + 1);
});

test('offline: nothing is marked, and the next attempt sends the runs', async () => {
  const database = await freshDatabase();
  await createRun(database, 'a', T0);
  await completeRun(database, 'a', T0 + 60_000);

  const offline = async () => ({ ok: false, offline: true, message: 'TypeError: Network request failed' });
  assert.equal((await syncPendingActivities(storeFor(database), offline)).state, 'offline');
  assert.equal(await countSyncedRuns(database), 0);

  const { calls, upload } = recordingUploader();
  assert.deepEqual(await syncPendingActivities(storeFor(database), upload), { state: 'synced', sent: 1 });
  assert.deepEqual(calls, [['a']]);
  assert.equal(await countSyncedRuns(database), 1);
});

test('a server error is not reported as offline and leaves runs pending', async () => {
  const database = await freshDatabase();
  await createRun(database, 'a', T0);
  await completeRun(database, 'a', T0 + 60_000);
  const rejected = async () => ({ ok: false, offline: false, message: 'new row violates row-level security policy' });
  assert.equal((await syncPendingActivities(storeFor(database), rejected)).state, 'error');
  assert.equal((await listPendingActivities(database)).length, 1);
});

test('cells payload: every route cell with its centre and resolution', () => {
  const route = [
    { latitude: 47.9189, longitude: 106.9176 },
    { latitude: 47.9189, longitude: 106.9196 },
    { latitude: 47.9189, longitude: 106.9216 },
  ];
  const cells = routeToActivityCells(route);
  assert.deepEqual(cells.map(cell => cell.h), routeToCells(route));
  assert.ok(cells.length > 1);
  for (const cell of cells) {
    assert.deepEqual(Object.keys(cell), ['h', 'lat', 'lng', 'r']);
    assert.equal(cell.r, TERRITORY_RESOLUTION);
    assert.deepEqual([cell.lat, cell.lng], cellToLatLng(cell.h));
    assert.equal(latLngToCell(cell.lat, cell.lng, cell.r), cell.h);
  }
  // A single point still has a cell, though it has no line.
  assert.equal(routeToActivityCells(route.slice(0, 1)).length, 1);
  assert.deepEqual(routeToActivityCells([]), []);
});

test('activity rows carry cells, [] for a run without a route', async () => {
  const database = await freshDatabase();
  await createRun(database, 'done', T0);
  await addRoute(database, 'done', [[47.9189, 106.9176], [47.9189, 106.9216]]);
  await completeRun(database, 'done', T0 + 600_000);
  const territory = await captureRunTerritory(database, 'done');
  await createRun(database, 'empty', T0 + 700_000);
  await interruptRun(database, 'empty', T0 + 760_000);

  const [done, empty] = await listPendingActivities(database);
  assert.deepEqual(done.cells.map(cell => cell.h), territory.cells);
  assert.deepEqual(empty.cells, []);
  // Server-filled columns are never sent.
  for (const key of ['route', 'server_distance_meters', 'cells_status']) assert.equal(key in done, false);
});

test('network error messages are recognised', () => {
  assert.equal(isNetworkError('TypeError: Network request failed'), true);
  assert.equal(isNetworkError('Failed to fetch'), true);
  assert.equal(isNetworkError('new row violates row-level security policy'), false);
});

// ── Anonymous sign-in ─────────────────────────────────────────────────────────

/** A fake supabase.auth: a slow sign-in that creates a new account each call. */
function fakeAuth({ fail = 0 } = {}) {
  const auth = {
    session: null, accounts: 0, signIns: 0, failuresLeft: fail,
    async getSession() { return { data: { session: auth.session } }; },
    async signInAnonymously() {
      auth.signIns += 1;
      await new Promise(resolve => setTimeout(resolve, 20));
      if (auth.failuresLeft > 0) {
        auth.failuresLeft -= 1;
        return { data: { user: null }, error: { message: 'Network request failed' } };
      }
      auth.accounts += 1;
      auth.session = { user: { id: `anon-${auth.accounts}` } };
      return { data: { user: auth.session.user }, error: null };
    },
  };
  return auth;
}

test('concurrent sign-ins share one signInAnonymously: one anonymous account', async () => {
  const auth = fakeAuth();
  const ensureUserId = createEnsureUserId(auth);
  // App start, first sync and a foreground return, all at once.
  const ids = await Promise.all([ensureUserId(), ensureUserId(), ensureUserId(), ensureUserId()]);
  assert.deepEqual(ids, ['anon-1', 'anon-1', 'anon-1', 'anon-1']);
  assert.equal(auth.signIns, 1);
  assert.equal(auth.accounts, 1);
  // Later calls use the saved session.
  assert.equal(await ensureUserId(), 'anon-1');
  assert.equal(auth.signIns, 1);
});

test('a saved session never signs in again', async () => {
  const auth = fakeAuth();
  auth.session = { user: { id: 'saved' } };
  const ensureUserId = createEnsureUserId(auth);
  assert.deepEqual(await Promise.all([ensureUserId(), ensureUserId()]), ['saved', 'saved']);
  assert.equal(auth.signIns, 0);
});

test('offline sign-in fails for every waiting caller, and the next attempt tries again', async () => {
  const auth = fakeAuth({ fail: 1 });
  const ensureUserId = createEnsureUserId(auth);
  const results = await Promise.allSettled([ensureUserId(), ensureUserId()]);
  assert.deepEqual(results.map(result => result.status), ['rejected', 'rejected']);
  assert.match(results[0].reason.message, /Network request failed/);
  assert.equal(auth.signIns, 1);
  assert.equal(auth.accounts, 0);
  assert.equal(await ensureUserId(), 'anon-1');
  assert.equal(auth.signIns, 2);
  assert.equal(auth.accounts, 1);
});
