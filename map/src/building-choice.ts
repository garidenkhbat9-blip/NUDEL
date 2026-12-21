/**
 * Which building the user is in, decided from recent fixes rather than one
 * raw point, so GPS noise cannot hop the light to a neighbour. Pure: the map
 * only answers "which building contains this point".
 */

/** Fixes averaged into one position. */
export const HISTORY_SIZE = 10;
/** Older fixes say nothing about where the user is now. */
export const HISTORY_MAX_AGE_MS = 120_000;
/** A new building (or leaving one) needs fixes at least this precise... */
export const SWITCH_ACCURACY_METERS = 15;
/** ...for this many fixes in a row... */
export const SWITCH_FIXES = 3;
/** ...or for this long. */
export const SWITCH_MS = 10_000;
/** The building already chosen is kept while fixes are at least this precise. */
export const KEEP_ACCURACY_METERS = 40;
/** Without a fix for this long the light goes off. */
export const NO_FIX_MS = 30_000;
/** Slower than this the user is standing still, and the building is not changed. */
export const STATIONARY_SPEED = .5;

export type Fix = { longitude: number; latitude: number; accuracy: number; timestamp: number };
/** A fix, and the building containing the averaged position after it: an id, null for none, undefined if unknown. */
export type HistoryEntry = Fix & { building?: string | null };

/** Adds a fix: keeps the last 10, none older than two minutes, in time order. */
export function addFix<T extends Fix>(history: readonly T[], fix: T): T[] {
  return [...history, fix]
    .filter(entry => fix.timestamp - entry.timestamp <= HISTORY_MAX_AGE_MS && entry.timestamp <= fix.timestamp)
    .slice(-HISTORY_SIZE);
}

/** Position averaged with weights 1/accuracy², so precise fixes count most. */
export function weightedPosition(history: readonly Fix[]): [longitude: number, latitude: number] | null {
  let weights = 0, longitude = 0, latitude = 0;
  for (const fix of history) {
    const weight = 1 / Math.max(fix.accuracy, 1) ** 2;
    weights += weight;
    longitude += fix.longitude * weight;
    latitude += fix.latitude * weight;
  }
  return weights > 0 ? [longitude / weights, latitude / weights] : null;
}

export function distanceMeters(a: Fix, b: Fix) {
  const x = (b.longitude - a.longitude) * Math.cos((a.latitude + b.latitude) / 2 * Math.PI / 180);
  return Math.hypot(x, b.latitude - a.latitude) * 111_320;
}

/**
 * Ground speed across the whole history (10 fixes, two minutes at most);
 * undefined with too little of it. Over the whole history, not just the last
 * seconds, so someone who walks out of a building and then stops still counts
 * as having moved until the history has turned over.
 */
export function recentSpeed(history: readonly Fix[]): number | undefined {
  const first = history[0];
  const latest = history.at(-1);
  if (!first || !latest || latest.timestamp - first.timestamp < 1000) return undefined;
  return distanceMeters(first, latest) / ((latest.timestamp - first.timestamp) / 1000);
}

/**
 * The building to light: the current one is kept unless the averaged
 * position has been in another (or in none) for 3 precise fixes in a row or
 * 10 seconds while the user moves. Off when fixes are vague or have stopped.
 */
export function chooseBuilding(
  history: readonly HistoryEntry[],
  current: string | null,
  now = history.at(-1)?.timestamp ?? 0,
): string | null {
  const latest = history.at(-1);
  if (!latest || now - latest.timestamp > NO_FIX_MS || latest.accuracy > KEEP_ACCURACY_METERS) return null;
  const candidate = latest.building;
  if (candidate === undefined || candidate === current) return current;
  // The precise run of fixes that agree on the candidate, newest first.
  let count = 0;
  let since = latest.timestamp;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const entry = history[i];
    if (entry.building !== candidate || entry.accuracy > SWITCH_ACCURACY_METERS) break;
    count += 1;
    since = entry.timestamp;
  }
  if (count < SWITCH_FIXES && (count === 0 || latest.timestamp - since < SWITCH_MS)) return current;
  // Standing still, a drifting average must not move the light.
  const speed = recentSpeed(history);
  if (current !== null && speed !== undefined && speed < STATIONARY_SPEED) return current;
  return candidate;
}
