import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/stats/badges";
      export * from "./src/stats/profile-stats";
      export { readProfileSource } from "./src/stats/stats-storage-core";
      export { RUN_DATABASE_SCHEMA } from "./src/location/run-storage-core";
      export { TERRITORY_DATABASE_SCHEMA } from "./src/territory/territory-storage-core";
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  buildProfileStats, computeBadges, longestStreak, readProfileSource, sinceLabel,
  RUN_DATABASE_SCHEMA, TERRITORY_DATABASE_SCHEMA,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const ub = (month, day, hour = 12, year = 2026) => Date.UTC(year, month - 1, day, hour - 8);
const NOW = ub(12, 15);
const run = (id, startedAt, distance = 5000, fresh = null, status = 'completed') =>
  ({ id, started_at: startedAt, distance, duration: 1800, status, fresh });
const earned = badges => badges.filter(badge => badge.earned).map(badge => badge.id);

test('badges are earned only at their thresholds', () => {
  assert.deepEqual(earned(computeBadges({ runCount: 0, totalMeters: 0, longestStreakDays: 0, territoryTotal: 0 })), []);
  assert.deepEqual(earned(computeBadges({ runCount: 1, totalMeters: 49_999, longestStreakDays: 6, territoryTotal: 99 })), ['first-run']);
  assert.deepEqual(
    earned(computeBadges({ runCount: 9, totalMeters: 50_000, longestStreakDays: 7, territoryTotal: 100 })),
    ['first-run', 'fifty-km', 'seven-day-streak', 'hundred-cells'],
  );
});

test('longest streak counts the best run of consecutive Ulaanbaatar days', () => {
  assert.equal(longestStreak([]), 0);
  const days = [1, 2, 3, 5, 6, 7, 8, 8, 10].map(day => ({ started_at: ub(12, day, 7) }));
  assert.equal(longestStreak(days), 4);
  // 23:30 and 00:30 UB are consecutive days even though both are the same UTC day.
  assert.equal(longestStreak([{ started_at: ub(12, 1, 23) }, { started_at: ub(12, 2, 0) }]), 2);
});

test('since label names the first run month', () => {
  assert.equal(sinceLabel(null, NOW), 'Эхний гүйлтээ хүлээж байна');
  assert.equal(sinceLabel(ub(11, 3), NOW), '11-р сараас хойш гүйж байна');
  assert.equal(sinceLabel(ub(9, 3, 12, 2025), NOW), '2025 оны 9-р сараас хойш гүйж байна');
});

test('profile totals and newest-first run list', () => {
  const stats = buildProfileStats({
    runs: [
      run('a', ub(11, 3, 7), 4000, 3),
      run('b', ub(12, 14, 18), 12000, null),
      run('live', ub(12, 15, 9), 100, null, 'active'),
    ],
    territoryTotal: 42,
  }, NOW);
  assert.equal(stats.totalMeters, 16000);
  assert.equal(stats.runCount, 2);
  assert.equal(stats.longestMeters, 12000);
  assert.equal(stats.territoryTotal, 42);
  assert.equal(stats.since, '11-р сараас хойш гүйж байна');
  assert.deepEqual(stats.runs.map(item => [item.id, item.title, item.when, item.fresh]), [
    ['b', 'Оройн гүйлт', 'Өчигдөр', null],
    ['a', 'Өглөөний гүйлт', '11/3', 3],
  ]);
  assert.deepEqual(earned(stats.badges), ['first-run']);
});

class TestDatabase {
  constructor() { this.database = new DatabaseSync(':memory:'); }
  async execAsync(sql) { this.database.exec(sql); }
  async runAsync(sql, ...params) { return { changes: Number(this.database.prepare(sql).run(...params).changes) }; }
  async getFirstAsync(sql, ...params) { return this.database.prepare(sql).get(...params) ?? null; }
  async getAllAsync(sql, ...params) { return this.database.prepare(sql).all(...params); }
}

test('reads runs, per-run captures and thinned routes', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);
  await database.runAsync("INSERT INTO runs (id, started_at, distance, duration, status) VALUES ('a', 1, 4000, 100, 'completed'), ('b', 2, 100, 10, 'interrupted'), ('live', 3, 0, 0, 'active')");
  for (let index = 0; index < 200; index += 1) {
    await database.runAsync("INSERT INTO route_points (run_id, latitude, longitude, accuracy, timestamp) VALUES ('a', ?, 106.9, 5, ?)", 47.9 + index / 10000, index);
  }
  await database.runAsync("INSERT INTO route_points (run_id, latitude, longitude, accuracy, timestamp) VALUES ('live', 47.9, 106.9, 5, 1)");
  await database.runAsync("INSERT INTO territory_cells_local (h3, first_captured_at, last_captured_at) VALUES ('x', 1, 1), ('y', 1, 1)");
  await database.runAsync("INSERT INTO territory_run_captures (run_id, captured_at, cells, fresh) VALUES ('a', 1, '[\"x\",\"y\"]', '[\"x\",\"y\"]')");

  const source = await readProfileSource(database);
  assert.deepEqual(source.runs.map(item => [item.id, item.fresh]), [['b', null], ['a', 2]]);
  assert.equal(source.territoryTotal, 2);
  assert.equal(source.routes.get('a').length, 48);
  assert.equal(source.routes.get('a')[0].latitude, 47.9);
  assert.ok(Math.abs(source.routes.get('a')[47].latitude - 47.9199) < 1e-9);
  assert.equal(source.routes.has('live'), false);
});
