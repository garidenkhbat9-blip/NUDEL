import { appendRoutePoint, type RecordedRoutePoint, type RunPause } from './route-recording';
import type { LocationReading } from './foreground-location';

export type RunStatus = 'active' | 'completed' | 'interrupted';

export type StoredRun = {
  id: string;
  started_at: number;
  ended_at: number | null;
  distance: number;
  duration: number;
  status: RunStatus;
};

export type StoredRunWithRoute = StoredRun & { route: RecordedRoutePoint[]; pauses: RunPause[] };

export type RunSqlValue = string | number | null;

export type RunSqlConnection = {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: RunSqlValue[]): Promise<{ changes: number }>;
  getFirstAsync<T>(source: string, ...params: RunSqlValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: RunSqlValue[]): Promise<T[]>;
};

export type RunSqlDatabase = RunSqlConnection & {
  withExclusiveTransactionAsync(task: (transaction: RunSqlConnection) => Promise<void>): Promise<void>;
};

export const RUN_DATABASE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    distance REAL NOT NULL DEFAULT 0,
    duration INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'interrupted'))
  );
  CREATE TABLE IF NOT EXISTS route_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL REFERENCES runs(id),
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy REAL NOT NULL,
    timestamp INTEGER NOT NULL,
    UNIQUE (run_id, timestamp)
  );
  CREATE INDEX IF NOT EXISTS route_points_run_timestamp
    ON route_points (run_id, timestamp);
  CREATE INDEX IF NOT EXISTS runs_status_started
    ON runs (status, started_at DESC);
  CREATE TABLE IF NOT EXISTS run_pauses (
    run_id TEXT NOT NULL REFERENCES runs(id),
    paused_at INTEGER NOT NULL,
    resumed_at INTEGER,
    PRIMARY KEY (run_id, paused_at)
  );
`;

/** Seconds run up to a moment, without the paused time. Takes that moment as three parameters. */
const RUN_DURATION = `MAX(duration, CAST((? - started_at - (
  SELECT COALESCE(SUM(MAX(0, MIN(COALESCE(resumed_at, ?), ?) - paused_at)), 0)
  FROM run_pauses WHERE run_id = runs.id
)) / 1000 AS INTEGER))`;

export async function createRun(
  database: RunSqlDatabase,
  id: string,
  startedAt: number,
): Promise<void> {
  await database.withExclusiveTransactionAsync(async transaction => {
    const activeRun = await transaction.getFirstAsync<{ id: string }>(
      "SELECT id FROM runs WHERE status = 'active' LIMIT 1",
    );
    if (activeRun) throw new Error('An unfinished run must be completed before starting another.');
    await transaction.runAsync(
      'INSERT INTO runs (id, started_at, status) VALUES (?, ?, ?)',
      id, startedAt, 'active',
    );
  });
}

export async function interruptRun(database: RunSqlDatabase, id: string, endedAt: number): Promise<void> {
  await database.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync(
      `UPDATE runs SET status = 'interrupted', ended_at = ?,
        duration = ${RUN_DURATION}
       WHERE id = ? AND status = 'active'`,
      endedAt, endedAt, endedAt, endedAt, id,
    );
  });
}

export async function completeRun(database: RunSqlDatabase, id: string, endedAt: number): Promise<boolean> {
  let completed = false;
  await database.withExclusiveTransactionAsync(async transaction => {
    const result = await transaction.runAsync(
      `UPDATE runs SET status = 'completed', ended_at = ?,
        duration = ${RUN_DURATION}
       WHERE id = ? AND status = 'active'`,
      endedAt, endedAt, endedAt, endedAt, id,
    );
    completed = result.changes > 0;
  });
  return completed;
}

export async function appendLocationToActiveRun(
  database: RunSqlDatabase,
  reading: LocationReading,
): Promise<{ runId: string; inserted: boolean } | null> {
  let result: { runId: string; inserted: boolean } | null = null;
  await database.withExclusiveTransactionAsync(async transaction => {
    const activeRun = await transaction.getFirstAsync<{ id: string; started_at: number }>(
      "SELECT id, started_at FROM runs WHERE status = 'active' ORDER BY started_at DESC LIMIT 1",
    );
    if (!activeRun) return;
    if (reading.timestamp < activeRun.started_at) {
      result = { runId: activeRun.id, inserted: false };
      return;
    }

    const previous = await transaction.getFirstAsync<RecordedRoutePoint>(
      `SELECT latitude, longitude, accuracy, timestamp FROM route_points
       WHERE run_id = ? ORDER BY timestamp DESC, id DESC LIMIT 1`,
      activeRun.id,
    );
    // Nothing is recorded during a pause, and the way from the last point before it is not a run.
    const [pause] = await transaction.getAllAsync<RunPause>(
      `SELECT paused_at, resumed_at FROM run_pauses
       WHERE run_id = ? AND paused_at < ? AND COALESCE(resumed_at, ?) > ? ORDER BY paused_at DESC LIMIT 1`,
      activeRun.id, reading.timestamp, reading.timestamp + 1, previous?.timestamp ?? 0,
    );
    if (pause && reading.timestamp < (pause.resumed_at ?? Infinity)) {
      result = { runId: activeRun.id, inserted: false };
      return;
    }
    const paused = !!pause;
    const start = previous && !paused ? [previous] : [];
    const filtered = appendRoutePoint(start, reading);
    if (filtered.route.length === start.length) {
      result = { runId: activeRun.id, inserted: false };
      return;
    }

    const point = filtered.route[filtered.route.length - 1];
    const inserted = await transaction.runAsync(
      `INSERT OR IGNORE INTO route_points
       (run_id, latitude, longitude, accuracy, timestamp) VALUES (?, ?, ?, ?, ?)`,
      activeRun.id, point.latitude, point.longitude, point.accuracy, point.timestamp,
    );
    if (inserted.changes > 0) {
      await transaction.runAsync(
        `UPDATE runs SET distance = distance + ?,
          duration = ${RUN_DURATION}
         WHERE id = ? AND status = 'active'`,
        paused ? 0 : filtered.distanceAdded, point.timestamp, point.timestamp, point.timestamp, activeRun.id,
      );
    }
    result = { runId: activeRun.id, inserted: inserted.changes > 0 };
  });
  return result;
}

export async function getActiveRun(database: RunSqlDatabase): Promise<StoredRunWithRoute | null> {
  const result: { active: StoredRun | null } = { active: null };
  await database.withExclusiveTransactionAsync(async transaction => {
    const runs = await transaction.getAllAsync<StoredRun>(
      "SELECT * FROM runs WHERE status = 'active' ORDER BY started_at DESC",
    );
    result.active = runs[0] ?? null;
    const now = Date.now();
    for (const duplicate of runs.slice(1)) {
      await transaction.runAsync(
        `UPDATE runs SET status = 'interrupted', ended_at = ?,
          duration = ${RUN_DURATION}
         WHERE id = ? AND status = 'active'`,
        now, now, now, now, duplicate.id,
      );
    }
  });
  return result.active ? getRunWithRoute(database, result.active.id) : null;
}

export async function getRunWithRoute(
  database: RunSqlDatabase,
  id: string,
): Promise<StoredRunWithRoute | null> {
  const run = await database.getFirstAsync<StoredRun>('SELECT * FROM runs WHERE id = ?', id);
  if (!run) return null;
  const route = await database.getAllAsync<RecordedRoutePoint>(
    `SELECT latitude, longitude, accuracy, timestamp FROM route_points
     WHERE run_id = ? ORDER BY timestamp ASC, id ASC`,
    id,
  );
  const pauses = await database.getAllAsync<RunPause>(
    'SELECT paused_at, resumed_at FROM run_pauses WHERE run_id = ? ORDER BY paused_at ASC', id,
  );
  return { ...run, route, pauses };
}

/** Returns false when the run is not active or is already paused. */
export async function pauseRun(database: RunSqlDatabase, id: string, at: number): Promise<boolean> {
  let changed = false;
  await database.withExclusiveTransactionAsync(async transaction => {
    const result = await transaction.runAsync(
      `INSERT OR IGNORE INTO run_pauses (run_id, paused_at)
       SELECT id, ? FROM runs WHERE id = ? AND status = 'active'
       AND NOT EXISTS (SELECT 1 FROM run_pauses WHERE run_id = runs.id AND resumed_at IS NULL)`,
      at, id,
    );
    changed = result.changes > 0;
  });
  return changed;
}

export async function resumeRun(database: RunSqlDatabase, id: string, at: number): Promise<boolean> {
  const result = await database.runAsync(
    'UPDATE run_pauses SET resumed_at = MAX(paused_at, ?) WHERE run_id = ? AND resumed_at IS NULL', at, id,
  );
  return result.changes > 0;
}

/** Removes a finished run with its points and pauses. Territory is rebuilt by the caller, in the same transaction. */
export async function deleteFinishedRun(
  database: RunSqlDatabase,
  id: string,
  afterDelete: (transaction: RunSqlConnection) => Promise<void>,
): Promise<boolean> {
  let deleted = false;
  await database.withExclusiveTransactionAsync(async transaction => {
    const run = await transaction.getFirstAsync<{ status: RunStatus }>('SELECT status FROM runs WHERE id = ?', id);
    if (!run || run.status === 'active') return;
    await transaction.runAsync('DELETE FROM route_points WHERE run_id = ?', id);
    await transaction.runAsync('DELETE FROM run_pauses WHERE run_id = ?', id);
    await transaction.runAsync('DELETE FROM territory_run_captures WHERE run_id = ?', id);
    await transaction.runAsync('DELETE FROM runs WHERE id = ?', id);
    await afterDelete(transaction);
    deleted = true;
  });
  return deleted;
}

export async function listRuns(database: RunSqlDatabase, limit = 10): Promise<StoredRun[]> {
  return database.getAllAsync<StoredRun>(
    'SELECT * FROM runs ORDER BY started_at DESC LIMIT ?',
    limit,
  );
}
