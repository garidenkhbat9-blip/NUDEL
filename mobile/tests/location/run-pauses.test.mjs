import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: 'export * from "./src/location/run-storage-core"; export * from "./src/territory/territory-storage-core";', resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'esm', alias: { '@': `${process.cwd()}/src` },
});
const lib = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const { appendLocationToActiveRun, captureRunTerritory, completeRun, createRun, deleteFinishedRun, getRunWithRoute, listLocalTerritoryCells, pauseRun, rebuildTerritory, resumeRun } = lib;

function open() {
  const database = new DatabaseSync(':memory:');
  database.exec('PRAGMA foreign_keys = ON');
  database.exec(lib.RUN_DATABASE_SCHEMA); database.exec(lib.TERRITORY_DATABASE_SCHEMA);
  const connection = {
    async execAsync(sql) { database.exec(sql); },
    async runAsync(sql, ...params) { return { changes: Number(database.prepare(sql).run(...params).changes) }; },
    async getFirstAsync(sql, ...params) { return database.prepare(sql).get(...params) ?? null; },
    async getAllAsync(sql, ...params) { return database.prepare(sql).all(...params); },
    async withExclusiveTransactionAsync(task) {
      database.exec('BEGIN IMMEDIATE');
      try { await task(connection); database.exec('COMMIT'); } catch (error) { database.exec('ROLLBACK'); throw error; }
    },
  };
  return connection;
}
const START = 1_700_000_000_000;
const at = (metres, seconds) => ({ latitude: 47.9 + metres / 111_194.93, longitude: 106.9, accuracy: 5, timestamp: START + seconds * 1000, speed: 3, heading: null });

test('a pause stops the clock, the distance and the points', async () => {
  const db = open();
  await createRun(db, 'a', START);
  await appendLocationToActiveRun(db, at(0, 1)); await appendLocationToActiveRun(db, at(100, 40));
  assert.equal(await pauseRun(db, 'a', START + 50_000), true);
  assert.equal(await pauseRun(db, 'a', START + 51_000), false);
  assert.equal((await appendLocationToActiveRun(db, at(300, 100))).inserted, false);
  assert.equal(await resumeRun(db, 'a', START + 150_000), true);
  assert.equal(await resumeRun(db, 'a', START + 151_000), false);
  assert.equal((await appendLocationToActiveRun(db, at(500, 160))).inserted, true);
  await appendLocationToActiveRun(db, at(600, 190));
  await completeRun(db, 'a', START + 200_000);
  const run = await getRunWithRoute(db, 'a');
  assert.equal(run.duration, 100);
  assert.equal(Math.round(run.distance), 200);
  assert.equal(run.route.length, 4);
});
test('finishing while paused does not count the pause', async () => {
  const db = open();
  await createRun(db, 'a', START);
  await pauseRun(db, 'a', START + 60_000);
  await completeRun(db, 'a', START + 600_000);
  assert.equal((await getRunWithRoute(db, 'a')).duration, 60);
});
test('territory is not filled across a pause', async () => {
  const db = open();
  await createRun(db, 'a', START);
  await appendLocationToActiveRun(db, at(0, 1)); await appendLocationToActiveRun(db, at(20, 10));
  await pauseRun(db, 'a', START + 20_000); await resumeRun(db, 'a', START + 100_000);
  await appendLocationToActiveRun(db, at(500, 110)); await appendLocationToActiveRun(db, at(520, 118));
  await completeRun(db, 'a', START + 120_000);
  const { cells } = await captureRunTerritory(db, 'a');
  assert.ok(cells.length <= 6, `${cells.length} cells`);
});
test('deleting a run gives back only the territory it alone had', async () => {
  const db = open();
  for (const [id, from, to, start] of [['a', 0, 200, 0], ['b', 100, 400, 10_000]]) {
    await createRun(db, id, START + start * 1000);
    for (let metres = from; metres <= to; metres += 20) await appendLocationToActiveRun(db, at(metres, start + 1 + (metres - from) / 3));
    await completeRun(db, id, START + (start + 200) * 1000);
    await captureRunTerritory(db, id);
  }
  const before = await listLocalTerritoryCells(db), b = (await lib.getRunTerritory(db, 'b')).cells;
  assert.equal(await deleteFinishedRun(db, 'a', rebuildTerritory), true);
  const after = await listLocalTerritoryCells(db);
  assert.deepEqual([...after].sort(), [...b].sort());
  assert.ok(after.length < before.length);
  assert.equal((await lib.getRunTerritory(db, 'b')).fresh.length, b.length);
  assert.equal(await getRunWithRoute(db, 'a'), null);
});
test('a run being recorded cannot be deleted', async () => {
  const db = open();
  await createRun(db, 'a', START);
  assert.equal(await deleteFinishedRun(db, 'a', rebuildTerritory), false);
  assert.ok(await getRunWithRoute(db, 'a'));
});
