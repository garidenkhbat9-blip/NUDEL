import type { RunSqlConnection, RunSqlDatabase } from '@/location/run-storage-core';
import { routeSegments, type RunPause } from '@/location/route-recording';
import { routeToCells, TERRITORY_RESOLUTION, type TerritoryPoint } from './cells';

/**
 * Additive migration: only new tables, created if missing, so existing runs
 * and route points are left as they are.
 *
 * territory_run_captures records which runs have already been counted, so a
 * retried capture can never count the same run twice.
 */
export const TERRITORY_DATABASE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS territory_cells_local (
    h3 TEXT PRIMARY KEY NOT NULL,
    first_captured_at INTEGER NOT NULL,
    last_captured_at INTEGER NOT NULL,
    capture_count INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS territory_run_captures (
    run_id TEXT PRIMARY KEY NOT NULL REFERENCES runs(id),
    captured_at INTEGER NOT NULL,
    cells TEXT NOT NULL,
    fresh TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS territory_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`;

export type RunTerritory = {
  runId: string;
  /** Every cell this run passed through. */
  cells: string[];
  /** The cells this run captured for the first time. */
  fresh: string[];
  /** All cells ever captured on this device. */
  total: number;
};

type CaptureRow = { run_id: string; cells: string; fresh: string };

function parseCells(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((cell): cell is string => typeof cell === 'string') : [];
  } catch {
    return [];
  }
}

async function countCells(connection: RunSqlConnection) {
  const row = await connection.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM territory_cells_local');
  return Number(row?.total ?? 0);
}

function fromRow(row: CaptureRow, total: number): RunTerritory {
  return { runId: row.run_id, cells: parseCells(row.cells), fresh: parseCells(row.fresh), total };
}

/** The cells of a saved run. The gap a pause leaves in the route is not filled in. */
export async function readRunCells(
  connection: RunSqlConnection, runId: string, resolution = TERRITORY_RESOLUTION,
): Promise<string[]> {
  const route = await connection.getAllAsync<TerritoryPoint & { timestamp: number }>(
    `SELECT latitude, longitude, timestamp FROM route_points
     WHERE run_id = ? ORDER BY timestamp ASC, id ASC`,
    runId,
  );
  const pauses = await connection.getAllAsync<RunPause>('SELECT paused_at, resumed_at FROM run_pauses WHERE run_id = ?', runId);
  return [...new Set(routeSegments(route, pauses).flatMap(segment => routeToCells(segment, resolution)))];
}

/** Upserts the cells and returns the ones that were not owned before. */
export async function upsertTerritoryCells(
  connection: RunSqlConnection,
  cells: readonly string[],
  capturedAt: number,
): Promise<string[]> {
  const fresh: string[] = [];
  for (const cell of cells) {
    const inserted = await connection.runAsync(
      `INSERT OR IGNORE INTO territory_cells_local
       (h3, first_captured_at, last_captured_at, capture_count) VALUES (?, ?, ?, 1)`,
      cell, capturedAt, capturedAt,
    );
    if (inserted.changes > 0) {
      fresh.push(cell);
    } else {
      await connection.runAsync(
        `UPDATE territory_cells_local
         SET last_captured_at = MAX(last_captured_at, ?), capture_count = capture_count + 1
         WHERE h3 = ?`,
        capturedAt, cell,
      );
    }
  }
  return fresh;
}

/**
 * Counts a completed run's route as territory, once. A second call for the
 * same run returns the first result and changes nothing. Runs that are not
 * completed are never counted.
 */
export async function captureRunTerritory(
  database: RunSqlDatabase,
  runId: string,
): Promise<RunTerritory | null> {
  const result: { value: RunTerritory | null } = { value: null };
  await database.withExclusiveTransactionAsync(async transaction => {
    const existing = await transaction.getFirstAsync<CaptureRow>(
      'SELECT run_id, cells, fresh FROM territory_run_captures WHERE run_id = ?', runId,
    );
    if (existing) {
      result.value = fromRow(existing, await countCells(transaction));
      return;
    }
    const run = await transaction.getFirstAsync<{ ended_at: number | null; status: string }>(
      'SELECT ended_at, status FROM runs WHERE id = ?', runId,
    );
    if (!run || run.status !== 'completed') return;

    const capturedAt = run.ended_at ?? Date.now();
    const cells = await readRunCells(transaction, runId);
    const fresh = await upsertTerritoryCells(transaction, cells, capturedAt);
    await transaction.runAsync(
      'INSERT INTO territory_run_captures (run_id, captured_at, cells, fresh) VALUES (?, ?, ?, ?)',
      runId, capturedAt, JSON.stringify(cells), JSON.stringify(fresh),
    );
    result.value = { runId, cells, fresh, total: await countCells(transaction) };
  });
  return result.value;
}

/** Counts every completed run's territory again, oldest first. Runs and route points are only read. */
export async function rebuildTerritory(transaction: RunSqlConnection, resolution = TERRITORY_RESOLUTION): Promise<void> {
  const previous = new Map((await transaction.getAllAsync<{ run_id: string; captured_at: number }>(
    'SELECT run_id, captured_at FROM territory_run_captures',
  )).map(row => [row.run_id, row.captured_at]));
  const runs = await transaction.getAllAsync<{ id: string; started_at: number; ended_at: number | null }>(
    `SELECT id, started_at, ended_at FROM runs WHERE status = 'completed'
     ORDER BY COALESCE(ended_at, started_at) ASC, started_at ASC`,
  );

  await transaction.runAsync('DELETE FROM territory_run_captures');
  await transaction.runAsync('DELETE FROM territory_cells_local');
  for (const run of runs) {
    const capturedAt = previous.get(run.id) ?? run.ended_at ?? run.started_at;
    const cells = await readRunCells(transaction, run.id, resolution);
    const fresh = await upsertTerritoryCells(transaction, cells, capturedAt);
    await transaction.runAsync(
      'INSERT INTO territory_run_captures (run_id, captured_at, cells, fresh) VALUES (?, ?, ?, ?)',
      run.id, capturedAt, JSON.stringify(cells), JSON.stringify(fresh),
    );
  }
}

/**
 * One-off rebuild when the territory resolution changes. Throws away the
 * territory tables and counts every completed run again from its route points,
 * oldest first, so "fresh" still means "first reached by this run". Runs and
 * route points are only read. The resolution is recorded in territory_meta, so
 * once it matches this does nothing. Returns whether a rebuild ran.
 */
export async function migrateTerritoryResolution(
  database: RunSqlDatabase,
  resolution = TERRITORY_RESOLUTION,
): Promise<boolean> {
  let rebuilt = false;
  await database.withExclusiveTransactionAsync(async transaction => {
    const stored = await transaction.getFirstAsync<{ value: string }>(
      "SELECT value FROM territory_meta WHERE key = 'resolution'",
    );
    if (stored?.value === String(resolution)) return;

    await rebuildTerritory(transaction, resolution);
    await transaction.runAsync(
      "INSERT OR REPLACE INTO territory_meta (key, value) VALUES ('resolution', ?)",
      String(resolution),
    );
    rebuilt = true;
  });
  return rebuilt;
}

/** A run's stored capture, or null if it was never counted. Changes nothing. */
export async function getRunTerritory(
  database: RunSqlConnection,
  runId: string,
): Promise<RunTerritory | null> {
  const row = await database.getFirstAsync<CaptureRow>(
    'SELECT run_id, cells, fresh FROM territory_run_captures WHERE run_id = ?', runId,
  );
  return row ? fromRow(row, await countCells(database)) : null;
}

/** Every cell captured on this device. Read-only. */
export async function listLocalTerritoryCells(connection: RunSqlConnection): Promise<string[]> {
  const rows = await connection.getAllAsync<{ h3: string }>('SELECT h3 FROM territory_cells_local');
  return rows.map(row => row.h3);
}
