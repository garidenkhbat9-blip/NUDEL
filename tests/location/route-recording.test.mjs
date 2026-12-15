import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';
import { DatabaseSync } from 'node:sqlite';

const bundle = await build({
  stdin: {
    contents: 'export * from "./src/location/route-recording";',
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const { appendRoutePoint, distanceBetweenRoutePoints } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`,
);

const storageBundle = await build({
  stdin: {
    contents: 'export * from "./src/location/run-storage-core";',
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  RUN_DATABASE_SCHEMA,
  appendLocationToActiveRun,
  completeRun,
  createRun,
  getActiveRun,
  getRunWithRoute,
  listRuns,
} = await import(`data:text/javascript;base64,${Buffer.from(storageBundle.outputFiles[0].text).toString('base64')}`);

class TestDatabase {
  constructor(database = new DatabaseSync(':memory:')) {
    this.database = database;
    this.transactionQueue = Promise.resolve();
  }
  async execAsync(sql) { this.database.exec(sql); }
  async runAsync(sql, ...params) {
    const result = this.database.prepare(sql).run(...params);
    return { changes: Number(result.changes) };
  }
  async getFirstAsync(sql, ...params) {
    return this.database.prepare(sql).get(...params) ?? null;
  }
  async getAllAsync(sql, ...params) {
    return this.database.prepare(sql).all(...params);
  }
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

const reading = (latitude, timestamp, accuracy = 8, speed = null) => ({
  latitude, longitude: 106.9, timestamp, accuracy, heading: null, speed,
});

test('records valid fixes in order and sums distance between accepted points', () => {
  const first = appendRoutePoint([], reading(47.9, 100_000));
  assert.equal(first.route.length, 1);
  assert.equal(first.distanceAdded, 0);

  const second = appendRoutePoint(first.route, reading(47.90005, 101_000));
  assert.equal(second.route.length, 2);
  assert.ok(second.distanceAdded > 5 && second.distanceAdded < 6);
  assert.equal(second.route[1].timestamp, 101_000);
  assert.equal(second.route[1].accuracy, 8);
});

test('rejects unknown/poor accuracy, invalid, duplicate, and out-of-order fixes', () => {
  const route = appendRoutePoint([], reading(47.9, 100_000)).route;
  for (const point of [
    reading(47.90005, 101_000, 25.1),
    reading(47.91, 101_000, null),
    reading(91, 101_000),
    reading(47.900005, 101_000),
    reading(47.91, 99_000),
  ]) {
    const result = appendRoutePoint(route, point);
    assert.equal(result.route, route);
    assert.equal(result.distanceAdded, 0);
  }
});

test('keeps a fix of exactly 25 m, the worst accuracy a route accepts', () => {
  const route = appendRoutePoint([], reading(47.9, 100_000, 25)).route;
  assert.equal(route.length, 1);
  assert.equal(appendRoutePoint(route, reading(47.90005, 101_000, 25, 3)).route.length, 2);
});

test('standing still adds no distance, with or without a reported speed', () => {
  for (const speed of [0.2, null]) {
    let route = appendRoutePoint([], reading(47.9, 100_000)).route;
    let total = 0;
    // Ten minutes of drift, up to 6.7 m away, with 8 m accuracy.
    for (let second = 10; second <= 600; second += 10) {
      const result = appendRoutePoint(route, reading(47.9 + (second % 20 ? 0.00006 : -0.00005), 100_000 + second * 1000 + 10_000, 8, speed));
      route = result.route; total += result.distanceAdded;
    }
    assert.equal(total, 0, `speed ${speed}`);
    assert.equal(route.length, 1);
  }
});

test('slow real movement is counted once it leaves the accuracy radius; running is kept at once', () => {
  const start = appendRoutePoint([], reading(47.9, 100_000)).route;
  assert.equal(appendRoutePoint(start, reading(47.90006, 130_000, 8, 0.3)).route.length, 1);
  const left = appendRoutePoint(start, reading(47.90009, 145_000, 8, 0.3));
  assert.equal(left.route.length, 2);
  assert.ok(left.distanceAdded > 9.9 && left.distanceAdded < 10.1);
  assert.equal(appendRoutePoint(start, reading(47.90004, 102_000, 20, 2.2)).route.length, 2);
});

test('rejects unrealistic jumps and computes great-circle distance', () => {
  const first = { latitude: 0, longitude: 0 };
  const second = { latitude: 0, longitude: 0.001 };
  assert.ok(distanceBetweenRoutePoints(first, second) > 111 && distanceBetweenRoutePoints(first, second) < 112);

  const route = appendRoutePoint([], reading(47.9, 100_000)).route;
  const jump = appendRoutePoint(route, reading(47.91, 101_000));
  assert.equal(jump.route, route);
  assert.equal(jump.distanceAdded, 0);
});

test('SQLite saves chronologically and deduplicates foreground/background points', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await createRun(database, 'run-one', 100_000);

  assert.equal((await appendLocationToActiveRun(database, reading(47.9, 99_999))).inserted, false);
  assert.equal((await appendLocationToActiveRun(database, reading(47.9, 100_000))).inserted, true);
  const acrossSources = await Promise.all([
    appendLocationToActiveRun(database, reading(47.90005, 102_000)),
    appendLocationToActiveRun(database, reading(47.90005, 102_000)),
  ]);
  assert.deepEqual(acrossSources.map(result => result?.inserted).sort(), [false, true]);
  assert.equal((await appendLocationToActiveRun(database, reading(47.91, 103_000))).inserted, false);
  assert.equal((await appendLocationToActiveRun(database, reading(47.9001, 104_000, 26))).inserted, false);

  const saved = await getRunWithRoute(database, 'run-one');
  assert.deepEqual(saved.route.map(point => point.timestamp), [100_000, 102_000]);
  assert.ok(saved.distance > 5 && saved.distance < 6);
});

test('active runs recover after database re-open; completed runs are never resumed', async () => {
  const persistent = new DatabaseSync(':memory:');
  const firstProcess = new TestDatabase(persistent);
  await firstProcess.execAsync(RUN_DATABASE_SCHEMA);
  await createRun(firstProcess, 'unfinished', 100_000);
  await appendLocationToActiveRun(firstProcess, reading(47.9, 100_000));

  const restartedProcess = new TestDatabase(persistent);
  const recovered = await getActiveRun(restartedProcess);
  assert.equal(recovered.id, 'unfinished');
  assert.equal(recovered.status, 'active');
  assert.equal(recovered.route.length, 1);

  assert.equal(await completeRun(restartedProcess, 'unfinished', 110_000), true);
  assert.equal(await getActiveRun(restartedProcess), null);
  await createRun(restartedProcess, 'second-run', 120_000);
  const runs = await listRuns(restartedProcess);
  assert.deepEqual(runs.map(run => [run.id, run.status]), [
    ['second-run', 'active'],
    ['unfinished', 'completed'],
  ]);
});

test('start is guarded against multiple active sessions and Stop completes once', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await createRun(database, 'active-run', 1_000);
  await assert.rejects(createRun(database, 'duplicate-run', 2_000), /unfinished run/);
  assert.equal(await completeRun(database, 'active-run', 11_000), true);
  assert.equal(await completeRun(database, 'active-run', 12_000), false);
});
