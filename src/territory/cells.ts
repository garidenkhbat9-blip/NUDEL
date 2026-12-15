// The polyfill must run before h3-js loads.
import './text-decoder-polyfill';
import { gridDistance, gridPathCells, latLngToCell } from 'h3-js';

/** H3 resolution of one territory cell. Resolution 10 is about 0.015 km², ~75 m edges. */
export const TERRITORY_RESOLUTION = 10;

/**
 * A gap wider than this many cells is not filled in: such a jump is a GPS
 * teleport or a long signal loss, not ground the runner covered.
 */
export const MAX_GAP_FILL_CELLS = 40;

export type TerritoryPoint = { latitude: number; longitude: number };

function isValidPoint(point: TerritoryPoint) {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90
    && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180;
}

/** The cells between two cells, both ends included, or null if H3 cannot draw the line. */
function pathBetween(from: string, to: string): string[] | null {
  try {
    if (gridDistance(from, to) > MAX_GAP_FILL_CELLS) return null;
    return gridPathCells(from, to);
  } catch {
    // Lines across a pentagon or an icosahedron edge are undefined in H3.
    return null;
  }
}

/**
 * Every H3 cell a route passed through, in the order first entered, without
 * duplicates. When two consecutive points land in non-neighbouring cells, the
 * cells in between are filled in with gridPathCells.
 */
export function routeToCells(
  route: readonly TerritoryPoint[],
  resolution = TERRITORY_RESOLUTION,
): string[] {
  const cells: string[] = [];
  const seen = new Set<string>();
  const add = (cell: string) => {
    if (seen.has(cell)) return;
    seen.add(cell);
    cells.push(cell);
  };

  let previous: string | null = null;
  for (const point of route) {
    if (!isValidPoint(point)) continue;
    const cell = latLngToCell(point.latitude, point.longitude, resolution);
    if (previous !== null && cell !== previous) {
      for (const between of pathBetween(previous, cell) ?? [cell]) add(between);
    } else {
      add(cell);
    }
    previous = cell;
  }
  return cells;
}
