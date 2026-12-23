import type { RunSqlConnection, RunStatus } from '@/location/run-storage-core';
// cells must load first: it installs the text-decoder polyfill before h3-js.
import { routeToCells, TERRITORY_RESOLUTION } from '@/territory/cells';
import { routeSegments, type RecordedRoutePoint, type RunPause } from '@/location/route-recording';
import { cellToLatLng } from 'h3-js';

/**
 * Additive migration: adds runs.synced_at only if it is missing. Existing runs
 * keep every value and start as not yet synced (NULL).
 */
export async function ensureSyncColumn(connection: RunSqlConnection): Promise<void> {
  const columns = await connection.getAllAsync<{ name: string }>('PRAGMA table_info(runs)');
  if (columns.some(column => column.name === 'synced_at')) return;
  await connection.execAsync('ALTER TABLE runs ADD COLUMN synced_at INTEGER');
}

export type LineStringGeoJson = { type: 'LineString'; coordinates: [number, number][] };

/** One H3 cell of a run: id, its centre and its resolution. */
export type ActivityCell = { h: string; lat: number; lng: number; r: number };

/** One row of public.activities, as this device sends it. */
export type ActivityRow = {
  id: string;
  mode: 'run';
  distance_meters: number;
  duration_seconds: number;
  started_at: string;
  ended_at: string;
  route_geojson: LineStringGeoJson | null;
  cells_captured_count: number;
  /** Every cell the route passed through; [] when there are none. */
  cells: ActivityCell[];
};

type PendingRun = {
  id: string;
  started_at: number;
  ended_at: number | null;
  distance: number;
  duration: number;
  status: RunStatus;
};

/** GeoJSON wants [longitude, latitude]. A line needs at least two points. */
export function routeToGeoJson(
  route: readonly { latitude: number; longitude: number }[],
): LineStringGeoJson | null {
  if (route.length < 2) return null;
  return { type: 'LineString', coordinates: route.map(point => [point.longitude, point.latitude]) };
}

/** The route's cells, found the same way territory is counted. */
export function routeToActivityCells(
  route: readonly { latitude: number; longitude: number }[],
): ActivityCell[] {
  return withCentres(routeToCells(route));
}

function withCentres(cells: readonly string[]): ActivityCell[] {
  return cells.map(h => {
    const [lat, lng] = cellToLatLng(h);
    return { h, lat, lng, r: TERRITORY_RESOLUTION };
  });
}

function freshCount(value: string | undefined): number {
  if (!value) return 0;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function toActivityRow(
  run: PendingRun,
  route: readonly { latitude: number; longitude: number }[],
  cellsCapturedCount: number,
  cells: ActivityCell[] = routeToActivityCells(route),
): ActivityRow {
  const endedAt = run.ended_at ?? run.started_at + run.duration * 1000;
  return {
    id: run.id,
    mode: 'run',
    distance_meters: run.distance,
    duration_seconds: run.duration,
    started_at: new Date(run.started_at).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    route_geojson: routeToGeoJson(route),
    cells_captured_count: cellsCapturedCount,
    cells,
  };
}

/**
 * Finished runs not yet sent. An active run is never listed.
 * cells_captured_count is the run's new cells; a run never counted as territory sends 0.
 */
export async function listPendingActivities(
  connection: RunSqlConnection,
  limit = 50,
): Promise<ActivityRow[]> {
  const runs = await connection.getAllAsync<PendingRun>(
    `SELECT id, started_at, ended_at, distance, duration, status FROM runs
     WHERE status IN ('completed', 'interrupted') AND synced_at IS NULL
     ORDER BY started_at ASC LIMIT ?`,
    limit,
  );
  const rows: ActivityRow[] = [];
  for (const run of runs) {
    const route = await connection.getAllAsync<Pick<RecordedRoutePoint, 'latitude' | 'longitude' | 'timestamp'>>(
      `SELECT latitude, longitude, timestamp FROM route_points
       WHERE run_id = ? ORDER BY timestamp ASC, id ASC`,
      run.id,
    );
    const capture = await connection.getFirstAsync<{ fresh: string }>(
      'SELECT fresh FROM territory_run_captures WHERE run_id = ?', run.id,
    );
    // The gap a pause leaves in the route is not filled in, as on this phone.
    const pauses = await connection.getAllAsync<RunPause>('SELECT paused_at, resumed_at FROM run_pauses WHERE run_id = ?', run.id);
    const cells = [...new Set(routeSegments(route, pauses).flatMap(segment => routeToCells(segment)))];
    rows.push(toActivityRow(run, route, freshCount(capture?.fresh), withCentres(cells)));
  }
  return rows;
}

export async function markActivitiesSynced(
  connection: RunSqlConnection,
  ids: readonly string[],
  syncedAt: number,
): Promise<void> {
  for (const id of ids) {
    await connection.runAsync(
      'UPDATE runs SET synced_at = ? WHERE id = ? AND synced_at IS NULL', syncedAt, id,
    );
  }
}

export async function countSyncedRuns(connection: RunSqlConnection): Promise<number> {
  const row = await connection.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM runs WHERE synced_at IS NOT NULL',
  );
  return Number(row?.total ?? 0);
}

export type UploadResult = { ok: true } | { ok: false; offline: boolean; message: string };

export type ActivitySyncStore = {
  listPending(): Promise<ActivityRow[]>;
  markSynced(ids: readonly string[], syncedAt: number): Promise<void>;
};

export type SyncOutcome =
  | { state: 'synced'; sent: number }
  | { state: 'offline'; message: string }
  | { state: 'error'; message: string };

/**
 * Sends every pending run once. synced_at is written only after the upload
 * succeeded, so a failed attempt leaves the runs pending for the next try.
 */
export async function syncPendingActivities(
  store: ActivitySyncStore,
  upload: (rows: ActivityRow[]) => Promise<UploadResult>,
  now: () => number = Date.now,
): Promise<SyncOutcome> {
  let sent = 0;
  // Bounded, so a store that never marks rows can never loop forever.
  for (let round = 0; round < 20; round += 1) {
    const pending = await store.listPending();
    if (pending.length === 0) return { state: 'synced', sent };
    const result = await upload(pending);
    if (!result.ok) {
      return result.offline
        ? { state: 'offline', message: result.message }
        : { state: 'error', message: result.message };
    }
    await store.markSynced(pending.map(row => row.id), now());
    sent += pending.length;
  }
  return { state: 'synced', sent };
}

/** Errors that mean the device could not reach the server. */
export function isNetworkError(message: string): boolean {
  return /network|fetch|timed? ?out|offline|internet|abort|ENOTFOUND|ECONN/i.test(message);
}

/** The part of supabase.auth that signing in needs. */
export type AnonymousAuth = {
  getSession(): Promise<{ data: { session: { user: { id: string } } | null } }>;
  signInAnonymously(): Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }>;
};

/**
 * Returns the saved session's user id, or signs in anonymously. Calls made
 * while one is in progress share it, so one person never gets two anonymous
 * accounts. A failure is not remembered: the next call tries again.
 */
export function createEnsureUserId(auth: AnonymousAuth): () => Promise<string> {
  let pending: Promise<string> | null = null;
  async function signIn() {
    const { data } = await auth.getSession();
    if (data.session) return data.session.user.id;
    const signedIn = await auth.signInAnonymously();
    if (signedIn.error || !signedIn.data.user) {
      throw new Error(signedIn.error?.message ?? 'Anonymous sign-in returned no user.');
    }
    return signedIn.data.user.id;
  }
  return () => {
    pending ??= signIn().finally(() => { pending = null; });
    return pending;
  };
}
