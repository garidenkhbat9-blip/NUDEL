import { appendRoutePoint, type RecordedRoutePoint } from './route-recording';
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

export type StoredRunWithRoute = StoredRun & { route: RecordedRoutePoint[] };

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
`;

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
        duration = MAX(duration, CAST((? - started_at) / 1000 AS INTEGER))
       WHERE id = ? AND status = 'active'`,
      endedAt, endedAt, id,
    );
  });
}

export async function completeRun(database: RunSqlDatabase, id: string, endedAt: number): Promise<boolean> {
  let completed = false;
  await database.withExclusiveTransactionAsync(async transaction => {
    const result = await transaction.runAsync(
      `UPDATE runs SET status = 'completed', ended_at = ?,
        duration = MAX(duration, CAST((? - started_at) / 1000 AS INTEGER))
       WHERE id = ? AND status = 'active'`,
      endedAt, endedAt, id,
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
    const filtered = appendRoutePoint(previous ? [previous] : [], reading);
    if (filtered.route.length === (previous ? 1 : 0)) {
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
          duration = MAX(duration, CAST((? - started_at) / 1000 AS INTEGER))
         WHERE id = ? AND status = 'active'`,
        filtered.distanceAdded, point.timestamp, activeRun.id,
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
    for (const duplicate of runs.slice(1)) {
      await transaction.runAsync(
        `UPDATE runs SET status = 'interrupted', ended_at = ?,
          duration = MAX(duration, CAST((? - started_at) / 1000 AS INTEGER))
         WHERE id = ? AND status = 'active'`,
        Date.now(), Date.now(), duplicate.id,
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
  return { ...run, route };
}

export async function listRuns(database: RunSqlDatabase, limit = 10): Promise<StoredRun[]> {
  return database.getAllAsync<StoredRun>(
    'SELECT * FROM runs ORDER BY started_at DESC LIMIT ?',
    limit,
  );
}
