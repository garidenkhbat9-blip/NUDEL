import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: ['src/stats/trend-stats.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const { badgeProgress, buildTrends, compareRun, greeting } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const ub = (month, day, hour = 12, year = 2026) => Date.UTC(year, month - 1, day, hour - 8);
const NOW = ub(12, 15);
const run = (id, startedAt, meters, pace = 300, fresh = null) => ({ id, startedAt, meters, seconds: 1800, paceSecondsPerKm: pace, fresh });

test('no runs gives empty numbers, never invented ones', () => {
  const trends = buildTrends([], NOW);
  assert.deepEqual(trends.month, { meters: 0, runs: 0, change: null, line: Array(15).fill(0) });
  assert.deepEqual([trends.bestPace, trends.streakDays, trends.paces.length, trends.calendar.active], [null, 0, 0, 0]);
  assert.equal(trends.calendar.days.length, 31);
  assert.deepEqual(compareRun([], NOW), { meters: null, paceSeconds: null, recent: [] });
});
test('the month is compared with the same days of the month before', () => {
  const trends = buildTrends([run('d', ub(12, 15, 1), 3000), run('c', ub(12, 2), 3000), run('b', ub(11, 20), 90000), run('a', ub(11, 3), 4000)], NOW);
  assert.equal(trends.month.meters, 6000);
  assert.equal(trends.month.change, 50);
  assert.deepEqual([trends.month.line[0], trends.month.line[1], trends.month.line[14]], [0, 3000, 6000]);
  assert.equal(trends.calendar.active, 2);
});
test('January looks back at December', () => {
  assert.equal(buildTrends([run('b', ub(1, 2, 12, 2027), 1000), run('a', ub(12, 1), 2000)], ub(1, 5, 12, 2027)).month.change, -50);
});
test('best pace ignores very short runs and a run compares with the one before', () => {
  const runs = [run('c', 3, 5000, 290, 4), run('b', 2, 4000, 310, null), run('a', 1, 200, 100, 0)];
  assert.equal(buildTrends(runs, NOW).bestPace, 290);
  const result = compareRun(runs, 3);
  assert.deepEqual([result.meters, result.paceSeconds], [1000, 20]);
  assert.deepEqual(result.recent.map(item => [item.id, item.current]), [['a', false], ['b', false], ['c', true]]);
  assert.equal(compareRun(runs, 1).meters, null);
});
test('greeting follows Ulaanbaatar time', () => {
  assert.deepEqual([greeting(ub(12, 1, 7)), greeting(ub(12, 1, 12)), greeting(ub(12, 1, 23))], ['Өглөөний мэнд,', 'Өдрийн мэнд,', 'Оройн мэнд,']);
});
test('a phone left recording indoors never sets a pace', () => {
  const trends = buildTrends([run('b', ub(12, 15), 4, 820000), run('a', ub(12, 14), 1000, 1800)], NOW);
  assert.equal(trends.pace, 1800);
  assert.equal(trends.paces.length, 1);
  assert.equal(buildTrends([run('b', ub(12, 15), 4, 820000)], NOW).pace, null);
});
test('the calendar starts its weeks on Monday', () => {
  // 1 December 2026 is a Tuesday.
  assert.equal(buildTrends([], NOW).calendar.offset, 1);
});
test('badge progress stops at the target', () => {
  const totals = { runCount: 7, totalMeters: 12400, longestStreakDays: 2, territoryTotal: 4 };
  assert.deepEqual(badgeProgress('first-run', totals), { done: 1, label: '1/1 гүйлт' });
  assert.deepEqual(badgeProgress('hundred-cells', totals), { done: .04, label: '4/100 нутаг' });
  assert.equal(badgeProgress('fifty-km', totals).label, '12/50 км');
});
