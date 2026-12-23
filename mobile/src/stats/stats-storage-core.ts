import type { RunSqlConnection } from '@/location/run-storage-core';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { ubWeekStart, type HomeStatsSource } from './home-stats';

function freshCount(value: string): number {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch { return 0; }
}

/** Finished runs with their new-cell count, without routes. Read-only. */
export async function readProgressRuns(database: RunSqlConnection) {
  const runs = await database.getAllAsync<{ id: string; started_at: number; distance: number; duration: number }>(
    "SELECT id, started_at, distance, duration FROM runs WHERE status != 'active' ORDER BY started_at DESC",
  );
  const captures = await database.getAllAsync<{ run_id: string; fresh: string }>('SELECT run_id, fresh FROM territory_run_captures');
  const fresh = new Map(captures.map(row => [row.run_id, freshCount(row.fresh)]));
  return runs.map(run => ({ ...run, fresh: fresh.get(run.id) ?? null }));
}

/** At most this many points per run go into a list thumbnail. */
const THUMBNAIL_POINTS = 48;

/**
 * Every finished run with its captured-cell count and a thinned route for its
 * thumbnail, plus the territory total. Read-only.
 */
export async function readProfileSource(database: RunSqlConnection) {
  const runs = await database.getAllAsync<HomeStatsSource['runs'][number]>(
    `SELECT id, started_at, distance, duration, status FROM runs
     WHERE status != 'active' ORDER BY started_at DESC LIMIT 1000`,
  );
  const captures = await database.getAllAsync<{ run_id: string; fresh: string }>(
    'SELECT run_id, fresh FROM territory_run_captures',
  );
  const fresh = new Map(captures.map(row => [row.run_id, freshCount(row.fresh)]));
  const points = await database.getAllAsync<{ run_id: string; latitude: number; longitude: number }>(
    `SELECT route_points.run_id, latitude, longitude FROM route_points
     JOIN runs ON runs.id = route_points.run_id WHERE runs.status != 'active'
     ORDER BY route_points.run_id, timestamp ASC, route_points.id ASC`,
  );
  const routes = new Map<string, { latitude: number; longitude: number }[]>();
  for (const point of points) {
    const route = routes.get(point.run_id) ?? [];
    route.push({ latitude: point.latitude, longitude: point.longitude });
    routes.set(point.run_id, route);
  }
  for (const [id, route] of routes) {
    if (route.length <= THUMBNAIL_POINTS) continue;
    const step = (route.length - 1) / (THUMBNAIL_POINTS - 1);
    routes.set(id, Array.from({ length: THUMBNAIL_POINTS }, (_, index) => route[Math.round(index * step)]));
  }
  const territory = await database.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM territory_cells_local');
  return {
    runs: runs.map(run => ({ ...run, fresh: fresh.get(run.id) ?? null })),
    routes,
    territoryTotal: Number(territory?.total ?? 0),
  };
}

/** Read-only. Uses the existing runs, route_points and territory tables as they are. */
export async function readHomeStatsSource(
  database: RunSqlConnection,
  now: number,
): Promise<HomeStatsSource & { lastRunRoute: RecordedRoutePoint[] }> {
  const runs = await database.getAllAsync<HomeStatsSource['runs'][number]>(
    `SELECT id, started_at, distance, duration, status FROM runs
     WHERE status != 'active' ORDER BY started_at DESC LIMIT 1000`,
  );
  const territory = await database.getFirstAsync<{ total: number; week: number | null }>(
    `SELECT COUNT(*) AS total, SUM(CASE WHEN first_captured_at >= ? THEN 1 ELSE 0 END) AS week
     FROM territory_cells_local`,
    ubWeekStart(now),
  );
  const newest = runs[0];
  let lastRunFresh: number | null = null;
  let lastRunRoute: RecordedRoutePoint[] = [];
  if (newest) {
    const capture = await database.getFirstAsync<{ fresh: string }>(
      'SELECT fresh FROM territory_run_captures WHERE run_id = ?', newest.id,
    );
    if (capture) {
      try {
        const parsed: unknown = JSON.parse(capture.fresh);
        lastRunFresh = Array.isArray(parsed) ? parsed.length : 0;
      } catch { lastRunFresh = 0; }
    }
    lastRunRoute = await database.getAllAsync<RecordedRoutePoint>(
      `SELECT latitude, longitude, accuracy, timestamp FROM route_points
       WHERE run_id = ? ORDER BY timestamp ASC, id ASC`,
      newest.id,
    );
  }
  return {
    runs,
    territoryTotal: Number(territory?.total ?? 0),
    territoryThisWeek: Number(territory?.week ?? 0),
    lastRunFresh,
    lastRunRoute,
  };
}
