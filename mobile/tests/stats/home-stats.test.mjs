import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/stats/home-stats";
      export * from "./src/stats/stats-storage-core";
      export { RUN_DATABASE_SCHEMA } from "./src/location/run-storage-core";
      export { TERRITORY_DATABASE_SCHEMA } from "./src/territory/territory-storage-core";
    `,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  buildHomeStats, formatHomeDate, formatRunStartUB, formatDistance, formatHoursMinutes, formatKm, formatPace, readHomeStatsSource,
  relativeDay, routeThumbnailPath, runStreak, runTitleUB, ubWeekStart,
  RUN_DATABASE_SCHEMA, TERRITORY_DATABASE_SCHEMA,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

/** An Ulaanbaatar wall-clock time (UTC+8) as Unix ms. */
const ub = (month, day, hour = 12, minute = 0) => Date.UTC(2026, month - 1, day, hour - 8, minute);
// Tuesday, 15 December 2026, noon in Ulaanbaatar.
const NOW = ub(12, 15);
const run = (id, startedAt, distance = 5000, duration = 1800, status = 'completed') =>
  ({ id, started_at: startedAt, distance, duration, status });

test('dates and weeks follow Ulaanbaatar time and start on Monday', () => {
  assert.equal(formatHomeDate(NOW), 'Мягмар, 12-р сарын 15');
  assert.equal(formatRunStartUB(ub(12, 15, 18, 42)), 'Мягмар, 12-р сарын 15 · 18:42');
  // 00:30 on Wednesday in UB is still Tuesday in UTC.
  assert.equal(formatHomeDate(ub(12, 16, 0, 30)), 'Лхагва, 12-р сарын 16');
  assert.equal(ubWeekStart(NOW), ub(12, 14, 0));
  // Sunday belongs to the week that began the Monday before.
  assert.equal(ubWeekStart(ub(12, 20, 23)), ub(12, 14, 0));
  assert.equal(ubWeekStart(ub(12, 21, 0)), ub(12, 21, 0));
});

test('run titles use the Ulaanbaatar start hour', () => {
  assert.equal(runTitleUB(ub(12, 15, 5)), 'Өглөөний гүйлт');
  assert.equal(runTitleUB(ub(12, 15, 11)), 'Өдрийн гүйлт');
  assert.equal(runTitleUB(ub(12, 15, 17)), 'Оройн гүйлт');
  assert.equal(runTitleUB(ub(12, 15, 22)), 'Шөнийн гүйлт');
  assert.equal(runTitleUB(ub(12, 15, 4, 59)), 'Шөнийн гүйлт');
});

test('relative days', () => {
  assert.equal(relativeDay(ub(12, 15, 7), NOW), 'Өнөөдөр');
  assert.equal(relativeDay(ub(12, 14, 23), NOW), 'Өчигдөр');
  assert.equal(relativeDay(ub(12, 11, 9), NOW), 'Баасан');
  assert.equal(relativeDay(ub(12, 1, 9), NOW), '12/1');
});

test('formatting', () => {
  assert.equal(formatPace(372), '6′12″');
  assert.equal(formatPace(null), '—');
  assert.equal(formatPace(819981), '—');
  assert.deepEqual([formatDistance(0), formatDistance(24.4), formatDistance(5200)],
    [{ value: '0', unit: 'км' }, { value: '24', unit: 'м' }, { value: '5.2', unit: 'км' }]);
  assert.equal(formatHoursMinutes(4500), '1 ц 15 мин');
  assert.equal(formatHoursMinutes(900), '15 мин');
  assert.equal(formatKm(5200), '5.2');
  assert.equal(formatKm(0), '0');
});

test('streak ends today or yesterday and counts consecutive days', () => {
  assert.equal(runStreak([], NOW), 0);
  assert.equal(runStreak([run('a', ub(12, 15, 7)), run('b', ub(12, 14, 7)), run('c', ub(12, 13, 7))], NOW), 3);
  // Not run yet today: yesterday's streak still counts.
  assert.equal(runStreak([run('a', ub(12, 14, 7)), run('b', ub(12, 13, 7))], NOW), 2);
  // A gap breaks it.
  assert.equal(runStreak([run('a', ub(12, 13, 7))], NOW), 0);
  // Two runs on one day count once.
  assert.equal(runStreak([run('a', ub(12, 15, 7)), run('b', ub(12, 15, 19))], NOW), 1);
});

test('a new runner sees zeros', () => {
  const stats = buildHomeStats({ runs: [], territoryTotal: 0, territoryThisWeek: 0, lastRunFresh: null }, NOW);
  assert.equal(stats.week.meters, 0);
  assert.equal(stats.week.runs, 0);
  assert.equal(stats.streakDays, 0);
  assert.equal(stats.paceSecondsPerKm, null);
  assert.equal(stats.lastRun, null);
  assert.deepEqual(stats.goal, { done: 0, target: 3 });
  assert.deepEqual(stats.week.days.map(day => day.today), [false, true, false, false, false, false, false]);
});

test('week totals, columns, goal and last run', () => {
  const runs = [
    run('last-week', ub(12, 13, 9), 10000, 3600),
    run('mon', ub(12, 14, 18), 5200, 1930),
    run('tue', ub(12, 15, 7), 3000, 1000, 'interrupted'),
    run('live', ub(12, 15, 11), 100, 60, 'active'),
  ];
  const stats = buildHomeStats({ runs, territoryTotal: 142, territoryThisWeek: 12, lastRunFresh: 7 }, NOW);
  assert.equal(stats.week.runs, 2);
  assert.equal(stats.week.meters, 8200);
  assert.equal(stats.week.seconds, 2930);
  assert.deepEqual(stats.week.days.map(day => day.meters), [5200, 3000, 0, 0, 0, 0, 0]);
  assert.deepEqual(stats.week.days.map(day => day.future), [false, false, true, true, true, true, true]);
  assert.deepEqual(stats.goal, { done: 2, target: 3 });
  assert.equal(stats.streakDays, 3);
  assert.equal(Math.round(stats.paceSecondsPerKm), Math.round(6530 / 18.2));
  assert.deepEqual(stats.lastRun, { id: 'tue', title: 'Өглөөний гүйлт', when: 'Өнөөдөр', meters: 3000, seconds: 1000, fresh: 7 });
});

test('route thumbnail fits the square and keeps its shape', () => {
  assert.equal(routeThumbnailPath([], 48), '');
  assert.equal(routeThumbnailPath([{ latitude: 1, longitude: 1 }], 48), '');
  const path = routeThumbnailPath([
    { latitude: 47.9189, longitude: 106.9176 },
    { latitude: 47.9199, longitude: 106.9176 },
    { latitude: 47.9199, longitude: 106.9196 },
  ], 48, 8);
  assert.match(path, /^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
  for (const value of path.match(/[\d.]+/g).map(Number)) assert.ok(value >= 8 && value <= 40, `${value} outside padding`);
});

class TestDatabase {
  constructor() { this.database = new DatabaseSync(':memory:'); }
  async execAsync(sql) { this.database.exec(sql); }
  async runAsync(sql, ...params) { return { changes: Number(this.database.prepare(sql).run(...params).changes) }; }
  async getFirstAsync(sql, ...params) { return this.database.prepare(sql).get(...params) ?? null; }
  async getAllAsync(sql, ...params) { return this.database.prepare(sql).all(...params); }
}

test('reads runs, territory and the last route from the existing tables', async () => {
  const database = new TestDatabase();
  await database.execAsync(RUN_DATABASE_SCHEMA);
  await database.execAsync(TERRITORY_DATABASE_SCHEMA);

  const empty = await readHomeStatsSource(database, NOW);
  assert.deepEqual(empty, { runs: [], territoryTotal: 0, territoryThisWeek: 0, lastRunFresh: null, lastRunRoute: [] });

  await database.runAsync("INSERT INTO runs (id, started_at, ended_at, distance, duration, status) VALUES ('old', ?, ?, 4000, 1500, 'completed')", ub(12, 10), ub(12, 10, 13));
  await database.runAsync("INSERT INTO runs (id, started_at, ended_at, distance, duration, status) VALUES ('new', ?, ?, 5200, 1930, 'completed')", ub(12, 14, 18), ub(12, 14, 19));
  await database.runAsync("INSERT INTO runs (id, started_at, status) VALUES ('live', ?, 'active')", ub(12, 15, 11));
  await database.runAsync("INSERT INTO route_points (run_id, latitude, longitude, accuracy, timestamp) VALUES ('new', 47.91, 106.91, 5, 2), ('new', 47.92, 106.92, 5, 1)");
  await database.runAsync('INSERT INTO territory_cells_local (h3, first_captured_at, last_captured_at) VALUES (?, ?, ?), (?, ?, ?)', 'a', ub(12, 10), ub(12, 10), 'b', ub(12, 14, 19), ub(12, 14, 19));
  await database.runAsync("INSERT INTO territory_run_captures (run_id, captured_at, cells, fresh) VALUES ('new', ?, '[\"a\",\"b\"]', '[\"b\"]')", ub(12, 14, 19));

  const source = await readHomeStatsSource(database, NOW);
  assert.deepEqual(source.runs.map(row => row.id), ['new', 'old']);
  assert.equal(source.territoryTotal, 2);
  assert.equal(source.territoryThisWeek, 1);
  assert.equal(source.lastRunFresh, 1);
  assert.deepEqual(source.lastRunRoute.map(point => point.timestamp), [1, 2]);
});
