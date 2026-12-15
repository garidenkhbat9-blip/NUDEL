import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

// Like expo-sqlite, each exclusive transaction gets its own connection and a
// plain BEGIN, so overlapping writers really do hit "database is locked".
const pause = () => new Promise(resolve => setTimeout(resolve, 1));
class FakeDatabase {
  constructor(path) { this.path = path; this.database = new DatabaseSync(path, { timeout: 0 }); }
  async execAsync(sql) { await pause(); this.database.exec(sql); }
  async runAsync(sql, ...values) {
    await pause();
    return { changes: Number(this.database.prepare(sql).run(...values).changes) };
  }
  async getFirstAsync(sql, ...values) { await pause(); return this.database.prepare(sql).get(...values) ?? null; }
  async getAllAsync(sql, ...values) { await pause(); return this.database.prepare(sql).all(...values); }
  async withExclusiveTransactionAsync(task) {
    const transaction = new FakeDatabase(this.path);
    try {
      await transaction.execAsync('BEGIN');
      await task(transaction);
      await transaction.execAsync('COMMIT');
    } catch (error) {
      try { transaction.database.exec('ROLLBACK'); } catch {}
      throw error;
    } finally { transaction.database.close(); }
  }
}

let opened = [];
let directory;
globalThis.__openRunDatabase = async name => {
  const database = new FakeDatabase(join(directory, name));
  opened.push(database);
  return database;
};

const bundle = await build({
  stdin: {
    contents: `export * from "./src/location/run-time"; export * from "./src/location/run-storage";
      export * from "./src/constants/run-copy";
      export { appendLocationToActiveRun } from "./src/location/run-storage-core";`,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{
    name: 'fake-expo-sqlite',
    setup(builder) {
      builder.onResolve({ filter: /^expo-sqlite$/ }, () => ({ path: 'expo-sqlite', namespace: 'fake' }));
      builder.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({
        contents: 'export const openDatabaseAsync = name => globalThis.__openRunDatabase(name);',
      }));
    },
  }],
});
let launches = 0;
/** A fresh module instance: what a killed and reopened app sees. */
const launchApp = () => import(`data:text/javascript;base64,${
  Buffer.from(`${bundle.outputFiles[0].text}\n// launch ${launches++}`).toString('base64')}`);

test.beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'nudel-runs-')); });
test.afterEach(() => {
  for (const database of opened) if (database.database.isOpen) database.database.close();
  opened = [];
  rmSync(directory, { recursive: true, force: true });
});

const START = Date.UTC(2026, 11, 14, 16, 30);

test('five minutes in the background with no timer ticks still counts in full', async () => {
  const { elapsedSecondsSince, formatDuration } = await launchApp();
  const before = elapsedSecondsSince(START, START + 10_000);
  const after = elapsedSecondsSince(START, START + 10_000 + 5 * 60_000);
  assert.equal(after - before, 300);
  assert.equal(formatDuration(after), '05:10');
  assert.equal(formatDuration(3_725), '1:02:05');
  assert.equal(elapsedSecondsSince(START, START - 5_000), 0);
});

test('a run recovered after restart continues from its saved start, and Stop saves ms and seconds', async () => {
  const first = await launchApp();
  await first.createStoredRun('run', START);
  await first.appendLocationToStoredActiveRun(47.918, 106.917, 5, START + 20_000);
  opened[0].database.close();

  const second = await launchApp();
  const recovered = await second.getRecoverableRun();
  assert.equal(recovered.started_at, START);
  assert.equal(second.elapsedSecondsSince(recovered.started_at, START + 420_000, recovered.duration), 420);

  assert.equal(await second.completeStoredRun('run', START + 420_900), true);
  const saved = await second.getStoredRun('run');
  assert.deepEqual([saved.status, saved.ended_at, saved.duration], ['completed', START + 420_900, 420]);
  assert.equal(await second.getRecoverableRun(), null);
});

test('start date and time use the phone timezone across midnight', async () => {
  const { formatRunStart, formatRunStartShort } = await launchApp();
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Ulaanbaatar';
    assert.equal(formatRunStart(START), 'Мягмар, 12-р сарын 15 · 00:30');
    assert.equal(formatRunStartShort(START), 'Мягмар, 12/15 · 00:30');
    process.env.TZ = 'UTC';
    assert.equal(formatRunStart(START), 'Даваа, 12-р сарын 14 · 16:30');
  } finally {
    if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous;
  }
  assert.equal(formatRunStart(Number.NaN), '—');
});

test('every weekday is named in Mongolian', async () => {
  const { formatRunStartShort } = await launchApp();
  // 13 December 2026 is a Sunday.
  const names = Array.from({ length: 7 }, (_, day) => formatRunStartShort(new Date(2026, 11, 13 + day, 9, 5).getTime()));
  assert.deepEqual(names, [
    'Ням, 12/13 · 09:05', 'Даваа, 12/14 · 09:05', 'Мягмар, 12/15 · 09:05', 'Лхагва, 12/16 · 09:05',
    'Пүрэв, 12/17 · 09:05', 'Баасан, 12/18 · 09:05', 'Бямба, 12/19 · 09:05',
  ]);
});

test('a run is named after its local start hour', async () => {
  const { runTitle } = await launchApp();
  const at = (hour, minute) => runTitle(new Date(2026, 11, 14, hour, minute).getTime());
  assert.deepEqual([at(4, 59), at(5, 0), at(10, 59)], ['Шөнийн гүйлт', 'Өглөөний гүйлт', 'Өглөөний гүйлт']);
  assert.deepEqual([at(11, 0), at(16, 59)], ['Өдрийн гүйлт', 'Өдрийн гүйлт']);
  assert.deepEqual([at(17, 0), at(21, 59)], ['Оройн гүйлт', 'Оройн гүйлт']);
  assert.deepEqual([at(22, 0), at(0, 0)], ['Шөнийн гүйлт', 'Шөнийн гүйлт']);
});

test('run errors are shown in Mongolian and match the messages the app really raises', async () => {
  const { runErrorCopy, runErrorReasons, translateRunError } = await launchApp();
  const source = ['src/hooks/use-run-recording.ts', 'src/location/foreground-location.ts',
    'src/location/run-storage-core.ts', 'src/location/background-location-task.ts']
    .map(path => readFileSync(path, 'utf8')).join('\n');
  for (const message of [...Object.keys(runErrorCopy), ...runErrorReasons.flatMap(([before, after]) => [before, after])]) {
    assert.ok(source.includes(message), `no longer raised: ${message}`);
  }
  const [before, after, text] = runErrorReasons[0];
  const permission = 'Background location permission is not enabled.';
  assert.equal(translateRunError(before + permission + after), `${text}\n${runErrorCopy[permission]}`);
  assert.equal(translateRunError('disk full'), 'Алдаа гарлаа.\n(disk full)');
});

const readings = Array.from({ length: 10 }, (_, index) => ({
  latitude: 47.918 + index * 0.00005, longitude: 106.917, accuracy: 5,
  timestamp: START + (index + 1) * 1000, heading: null, speed: null,
}));

test('overlapping foreground and background writes lose no points and count no distance twice', async () => {
  const app = await launchApp();
  await app.createStoredRun('run', START);

  // Control: the same overlap without the queue fails, so this test can catch it.
  const unqueued = await Promise.allSettled(
    readings.slice(0, 2).map(reading => app.appendLocationToActiveRun(opened[0], reading)),
  );
  assert.ok(unqueued.some(result => result.status === 'rejected' && /locked/.test(result.reason.message)));
  opened[0].database.exec('DELETE FROM route_points; UPDATE runs SET distance = 0, duration = 0');

  await Promise.all(readings.flatMap(({ latitude, longitude, accuracy, timestamp }) => [
    app.appendLocationToStoredActiveRun(latitude, longitude, accuracy, timestamp),
    app.appendLocationToStoredActiveRun(latitude, longitude, accuracy, timestamp),
  ]));
  const saved = await app.getStoredRun('run');
  assert.equal(saved.route.length, readings.length);
  assert.ok(Math.abs(saved.distance - 50.04) < 0.1, `distance ${saved.distance}`);
});

test('one failed write does not block the next', async () => {
  const app = await launchApp();
  await app.createStoredRun('run', START);
  await assert.rejects(app.createStoredRun('other', START), /unfinished run/);
  assert.equal(await app.completeStoredRun('run', START + 1000), true);
});

test('the newest saved run tells the map whether a run is active', async () => {
  const app = await launchApp();
  const newest = async () => (await app.getRecentRuns(1))[0]?.status;
  assert.equal(await newest(), undefined);
  await app.createStoredRun('old', START);
  await app.completeStoredRun('old', START + 1000);
  assert.equal(await newest(), 'completed');
  await app.createStoredRun('new', START + 2000);
  assert.equal(await newest(), 'active');
  await assert.rejects(app.createStoredRun('third', START + 3000), /unfinished run/);
  assert.equal(await newest(), 'active');
});

test('Stop goes ahead of queued GPS writes and survives one that never finishes', async () => {
  const app = await launchApp();
  await app.createStoredRun('run', START);

  const save = reading => app.appendLocationToStoredActiveRun(
    reading.latitude, reading.longitude, reading.accuracy, reading.timestamp);
  const order = [];
  const queued = readings.map(reading => save(reading).then(result => order.push(result ? 'point' : 'late')));
  assert.equal(await app.completeStoredRun('run', START + 60_000).then(done => { order.push('stop'); return done; }), true);
  await Promise.all(queued);
  assert.ok(order.indexOf('stop') <= 1, order.join());
  assert.equal(order.filter(step => step === 'late').length, readings.length - order.indexOf('stop'));

  // A GPS write that hangs, as a stuck native call would.
  await app.createStoredRun('stuck', START + 100_000);
  const real = opened[0].withExclusiveTransactionAsync;
  opened[0].withExclusiveTransactionAsync = () => new Promise(() => {});
  void save({ ...readings[0], timestamp: START + 101_000 });
  await new Promise(resolve => setTimeout(resolve, 20));
  opened[0].withExclusiveTransactionAsync = real;
  const pressed = Date.now();
  assert.equal(await app.completeStoredRun('stuck', START + 160_000), true);
  assert.ok(Date.now() - pressed < 3000, `took ${Date.now() - pressed}ms`);
  // The hung write then gives up its turn, so a new run can still be created.
  await app.createStoredRun('next', START + 200_000);
  assert.equal((await app.getRecoverableRun()).id, 'next');
});

test('a locked database delays Stop but does not fail it', async () => {
  const app = await launchApp();
  await app.createStoredRun('run', START);
  const other = new DatabaseSync(opened[0].path, { timeout: 0 });
  other.exec('BEGIN IMMEDIATE');
  setTimeout(() => { other.exec('COMMIT'); other.close(); }, 400);
  assert.equal(await app.completeStoredRun('run', START + 5000), true);
});

test('GPS states are named in Mongolian, and a saved fix uses its speed', async () => {
  const app = await launchApp();
  assert.deepEqual(['ready', 'poor-accuracy', 'locating', 'permission-denied'].map(app.gpsLabel),
    ['GPS сайн', 'GPS сул байна', 'GPS хайж байна', 'GPS хаалттай']);
  await app.createStoredRun('run', START);
  const save = (meters, second, speed) => app.appendLocationToStoredActiveRun(
    47.918 + meters / 111_320, 106.917, 8, START + second * 1000, speed);
  assert.equal((await save(0, 1, 0)).inserted, true);
  assert.equal((await save(6, 2, 0.1)).inserted, false);
  assert.equal((await save(6, 3, 2.5)).inserted, true);
});
