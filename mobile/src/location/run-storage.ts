import * as SQLite from 'expo-sqlite';
import {
  appendLocationToActiveRun,
  completeRun,
  createRun,
  deleteFinishedRun,
  getActiveRun,
  getRunWithRoute,
  interruptRun,
  listRuns,
  pauseRun,
  resumeRun,
  RUN_DATABASE_SCHEMA,
  type RunSqlDatabase,
} from './run-storage-core';
import { within } from './within';
import {
  captureRunTerritory,
  getRunTerritory,
  listLocalTerritoryCells,
  migrateTerritoryResolution,
  rebuildTerritory,
  TERRITORY_DATABASE_SCHEMA,
} from '@/territory/territory-storage-core';
import { readHomeStatsSource, readProfileSource, readProgressRuns } from '@/stats/stats-storage-core';
import {
  countSyncedRuns,
  ensureSyncColumn,
  listPendingActivities,
  markActivitiesSynced,
} from '@/sync/activity-sync-core';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('nudel-runs.db').then(async database => {
      await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await database.execAsync(RUN_DATABASE_SCHEMA);
      await database.execAsync(TERRITORY_DATABASE_SCHEMA);
      // One-off territory rebuild after a resolution change. On failure it rolls
      // back and is retried on the next open; recording runs must still work.
      await migrateTerritoryResolution(database).catch(error => {
        console.log(`[NUDEL territory] resolution migration failed: ${String(error)}`);
      });
      // Cloud sync is optional: if this fails, recording runs must still work.
      await ensureSyncColumn(database).catch(error => {
        console.log(`[NUDEL sync] synced_at column not added: ${String(error)}`);
      });
      return database;
    }).catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

async function storage(): Promise<RunSqlDatabase> {
  return await getDatabase();
}

// Every exclusive transaction opens its own connection, so overlapping foreground
// and background GPS writes would fail with "database is locked". Run them in turn.
// A write that never settles gives up its turn, so it cannot block the rest forever.
const TURN_LIMIT_MS = 10_000;
let lastWrite: Promise<unknown> = Promise.resolve();
let writing: Promise<unknown> = Promise.resolve();
let stopping: Promise<unknown> = Promise.resolve();

function settled(work: Promise<unknown>, ms: number): Promise<unknown> {
  return within(work, ms, 'Still running.').catch(() => undefined);
}

function inTurn<T>(write: (database: RunSqlDatabase) => Promise<T>): Promise<T> {
  const turn = lastWrite.then(() => settled(stopping, TURN_LIMIT_MS));
  const result = turn.then(() => {
    const current = storage().then(write);
    writing = current;
    return current;
  });
  lastWrite = turn.then(() => settled(result, TURN_LIMIT_MS));
  return result;
}

const IN_FLIGHT_WAIT_MS = 1000;
const LOCK_RETRY_MS = 8000;

/**
 * Stopping goes ahead of every queued GPS write. Only the write already running is
 * given a moment to finish; if it still holds the database, stopping is retried.
 */
function aheadOfWrites<T>(write: (database: RunSqlDatabase) => Promise<T>): Promise<T> {
  const result = (async () => {
    await settled(writing, IN_FLIGHT_WAIT_MS);
    const database = await storage();
    const deadline = Date.now() + LOCK_RETRY_MS;
    for (;;) {
      try {
        return await write(database);
      } catch (error) {
        if (!/locked|busy/i.test(String(error)) || Date.now() >= deadline) throw error;
        console.log('[NUDEL stop] database is locked, retrying');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
  })();
  stopping = result;
  return result;
}

export async function createStoredRun(id: string, startedAt: number) {
  await inTurn(database => createRun(database, id, startedAt));
}

export async function interruptStoredRun(id: string, endedAt: number) {
  await inTurn(database => interruptRun(database, id, endedAt));
}

export async function completeStoredRun(id: string, endedAt: number) {
  return aheadOfWrites(database => completeRun(database, id, endedAt));
}

/** Pausing and resuming go ahead of queued GPS writes too: the clock must follow the finger. */
export async function pauseStoredRun(id: string, at: number) {
  return aheadOfWrites(database => pauseRun(database, id, at));
}

export async function resumeStoredRun(id: string, at: number) {
  return aheadOfWrites(database => resumeRun(database, id, at));
}

/** Removes a finished run and gives back the territory only it had captured. */
export async function deleteStoredRun(id: string) {
  return inTurn(database => deleteFinishedRun(database, id, rebuildTerritory));
}

export async function appendLocationToStoredActiveRun(latitude: number, longitude: number, accuracy: number | null, timestamp: number, speed: number | null = null) {
  return inTurn(database => appendLocationToActiveRun(database, {
    latitude, longitude, accuracy, timestamp, heading: null, speed,
  }));
}

export async function getRecoverableRun() {
  return inTurn(getActiveRun);
}

export async function getStoredRun(id: string) {
  return getRunWithRoute(await storage(), id);
}

export async function getRecentRuns(limit = 10) {
  return listRuns(await storage(), limit);
}

/** Counts a completed run as territory, once; a repeat returns the first result. */
export async function captureStoredRunTerritory(id: string) {
  return inTurn(database => captureRunTerritory(database, id));
}

export async function getStoredRunTerritory(id: string) {
  return getRunTerritory(await storage(), id);
}

/** Every territory cell captured on this device. Read-only. */
export async function getLocalTerritoryCells() {
  return listLocalTerritoryCells(await storage());
}

/** Everything the Home screen counts. Read-only. */
export async function getHomeStatsSource(now: number) {
  return readHomeStatsSource(await storage(), now);
}

/** Finished runs not yet sent to the cloud. Read-only. */
export async function getPendingActivities() {
  return listPendingActivities(await storage());
}

/** Writes synced_at in turn with GPS writes, so they never lock each other. */
export async function markStoredActivitiesSynced(ids: readonly string[], syncedAt: number) {
  await inTurn(database => markActivitiesSynced(database, ids, syncedAt));
}

export async function getSyncedRunCount() {
  return countSyncedRuns(await storage());
}

/** Every finished run for unlocks, missions and events. Read-only. */
export async function getProgressRuns() {
  return readProgressRuns(await storage());
}

/** Every finished run for the Profile screen. Read-only. */
export async function getProfileSource() {
  return readProfileSource(await storage());
}
