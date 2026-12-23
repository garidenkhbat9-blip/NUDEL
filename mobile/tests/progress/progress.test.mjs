import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: 'export * from "./src/progress/content"; export * from "./src/progress/progress"; export * from "./src/location/run-splits";', resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'esm', alias: { '@': `${process.cwd()}/src` },
});
const lib = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const { countedMeters, defaultContent, emptyProgress, isLookOpen, isRunnerOpen, nextRunner, parseContent, progressKm, runSplits, settle, visitedPoints } = lib;

const run = (id, started_at, km, { pace = 360, fresh = 0 } = {}) => ({ id, started_at, distance: km * 1000, duration: Math.round(km * pace), fresh });
const none = async () => [];
const mission = extra => ({ id: 'm', name: 'M', description: '', kind: 'distance', target: 5, points: [], radius: 40, ordered: false, reward: null, ...extra });
const event = extra => ({ id: 'e', name: 'E', description: '', startsAt: 1000, endsAt: 2000, kmBonus: 1, goalKm: 0, reward: null, missionIds: [], ...extra });

test('a new phone has exactly one runner and celebrates nothing', async () => {
  const { progress, earned } = await settle(null, [], defaultContent(), 1, none);
  assert.deepEqual(progress.looks, ['urban:0']);
  assert.deepEqual([progress.celebrate, earned.looks], [[], []]);
  assert.equal(nextRunner(defaultContent(), progress, 0).runner.id, 'police');
});
test('kilometres unlock once, are celebrated once and are never taken back', async () => {
  const first = await settle(null, [], defaultContent(), 1, none);
  const after = await settle(first.progress, [run('a', 2, 3.2)], defaultContent(), 3, none);
  assert.deepEqual(after.earned.looks, ['police:0', 'chef:0']);
  assert.deepEqual(after.progress.celebrate, ['police:0', 'chef:0']);
  const again = await settle(after.progress, [run('a', 2, 3.2)], defaultContent(), 4, none);
  assert.deepEqual(again.earned.looks, []);
  assert.deepEqual(again.progress, after.progress);
  const deleted = await settle(after.progress, [], defaultContent(), 5, none);
  assert.ok(isRunnerOpen(deleted.progress, 'chef'));
});
test('the runner already worn stays open', async () => {
  const { progress } = await settle(null, [], defaultContent(), 1, none, ['khan:1']);
  assert.ok(isLookOpen(progress, 'khan', 1) && !isLookOpen(progress, 'khan', 0));
});
test('a bus ride counts for nothing', () => {
  assert.equal(countedMeters(run('bus', 1, 10, { pace: 90 })), 0);
  assert.equal(countedMeters(run('run', 1, 10, { pace: 200 })), 10000);
  assert.equal(countedMeters({ id: 'x', started_at: 1, distance: 0, duration: 0, fresh: 0 }), 0);
});
test('an event bonus stays with its runs after the event leaves the file', async () => {
  const content = { ...defaultContent(), events: [event({ kmBonus: 2 })] };
  const { progress } = await settle(emptyProgress(), [run('in', 1500, 2), run('out', 2500, 2)], content, 3000, none);
  assert.equal(progressKm([run('in', 1500, 2), run('out', 2500, 2)], progress), 6);
  const later = await settle(progress, [run('in', 1500, 2)], defaultContent(), 9000, none);
  assert.equal(progressKm([run('in', 1500, 2)], later.progress), 4);
});
test('an event goal is plain kilometres and gives its reward', async () => {
  const content = { ...defaultContent(), events: [event({ kmBonus: 2, goalKm: 4, reward: { runner: 'khan', look: 0 } })] };
  const half = await settle(emptyProgress(), [run('a', 1500, 2)], content, 1600, none);
  assert.equal(half.earned.events.length, 0);
  const full = await settle(half.progress, [run('a', 1500, 2), run('b', 1700, 2)], content, 1800, none);
  assert.equal(full.earned.events[0].id, 'e');
  assert.ok(isLookOpen(full.progress, 'khan', 0));
});
test('a mission counts runs from after it was first seen', async () => {
  const content = { ...defaultContent(), missions: [mission({ reward: { runner: 'ninja', look: 1 } })] };
  const seen = await settle(emptyProgress(), [run('old', 5, 9)], content, 100, none);
  assert.deepEqual(seen.progress.missions, {});
  const short = await settle(seen.progress, [run('old', 5, 9), run('short', 200, 4)], content, 300, none);
  assert.deepEqual(short.progress.missions, {});
  const done = await settle(short.progress, [run('old', 5, 9), run('short', 200, 4), run('new', 400, 5)], content, 500, none);
  assert.equal(done.progress.missions.m, 400);
  assert.ok(isLookOpen(done.progress, 'ninja', 1));
});
test('an event mission needs a run inside the event', async () => {
  const content = { ...defaultContent(), missions: [mission({ kind: 'territory', target: 30 })], events: [event({ missionIds: ['m'] })] };
  const outside = await settle(emptyProgress(), [run('late', 2100, 5, { fresh: 50 })], content, 2200, none);
  assert.deepEqual(outside.progress.missions, {});
  const inside = await settle(emptyProgress(), [run('in', 1100, 5, { fresh: 50 })], content, 1200, none);
  assert.equal(inside.progress.missions.m, 1100);
});
test('points are reached between GPS fixes, in order when asked, never across a pause', async () => {
  const at = metres => ({ latitude: 47.9, longitude: 106.9 + metres / (111_195 * Math.cos(47.9 * Math.PI / 180)) });
  const points = [100, 500].map(metres => ({ lng: at(metres).longitude, lat: 47.9 }));
  const visit = mission({ kind: 'visit', points, radius: 30 });
  assert.equal(visitedPoints(visit, [[at(0), at(600)]]), 2);
  assert.equal(visitedPoints(visit, [[at(0), at(50)], [at(600)]]), 0);
  assert.equal(visitedPoints({ ...visit, ordered: true }, [[at(600), at(400), at(0)]]), 1);
  assert.equal(visitedPoints(visit, [[at(600), at(400), at(0)]]), 2);
  const content = { ...defaultContent(), missions: [visit] };
  const asked = [];
  const { progress } = await settle({ ...emptyProgress(), checked: { m: 10 } }, [run('a', 5, 1), run('b', 20, 1)], content, 30, async id => { asked.push(id); return [[at(0), at(600)]]; });
  assert.deepEqual([asked, progress.missions.m], [['b'], 20]);
});
test('published content is read, and anything else is refused', () => {
  assert.equal(parseContent('<!doctype html>'), null);
  assert.equal(parseContent({ rules: {} }), null);
  const content = parseContent({ format: 1, rules: { police: [4, 'x'] }, missions: [mission(), { id: 'bad' }, mission({ id: 'v', kind: 'visit' })], events: [event(), event({ endsAt: 1 })] });
  assert.deepEqual(content.rules.police, [4, 6]);
  assert.deepEqual([content.missions.map(item => item.id), content.events.length], [['m'], 1]);
});
test('splits read the clock between points and stop it in pauses', () => {
  const point = (metres, seconds) => ({ latitude: 47.9 + metres / 111_194.93, longitude: 106.9, accuracy: 5, timestamp: seconds * 1000 });
  const route = [point(0, 0), point(500, 150), point(1500, 450), point(2200, 660)];
  const splits = runSplits(route, [], 0);
  assert.deepEqual(splits.map(split => [split.km, Math.round(split.meters), Math.round(split.seconds)]), [[1, 1000, 300], [2, 1000, 300], [3, 200, 60]]);
  // Paused for 100 s after 500 m, walking 300 m meanwhile: neither the time nor the way counts.
  const paused = [point(0, 0), point(500, 150), point(800, 250), point(1300, 400)];
  const [first] = runSplits(paused, [{ paused_at: 151_000, resumed_at: 249_000 }], 0);
  assert.deepEqual([Math.round(first.meters), Math.round(first.seconds)], [1000, 302]);
});
