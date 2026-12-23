import { distanceBetweenRoutePoints, routeSegments, type RecordedRoutePoint, type RunPause } from './route-recording';

export type Split = { km: number; meters: number; seconds: number };
const KILOMETRE = 1000;
/** A shorter last piece says nothing about pace. */
const SHORTEST_REST = 100;

/**
 * Time taken by each full kilometre, then by what is left at the end. The clock runs from the start
 * of the run, stands still in pauses, and is read between two GPS points where a kilometre falls.
 */
export function runSplits(route: readonly RecordedRoutePoint[], pauses: readonly RunPause[], startedAt: number): Split[] {
  const splits: Split[] = [];
  const paused = (at: number) => pauses.reduce((sum, pause) => sum + Math.max(0, Math.min(pause.resumed_at ?? at, at) - pause.paused_at), 0);
  const clock = (at: number) => at - startedAt - paused(at);
  let meters = 0, from = 0, last = 0;
  for (const segment of routeSegments(route, pauses)) segment.forEach((point, index) => {
    const previous = segment[index - 1];
    last = clock(point.timestamp);
    if (!previous) return;
    const step = distanceBetweenRoutePoints(previous, point), before = clock(previous.timestamp);
    for (let at = (splits.length + 1) * KILOMETRE; step > 0 && at <= meters + step; at += KILOMETRE) {
      const time = before + (last - before) * ((at - meters) / step);
      splits.push({ km: splits.length + 1, meters: KILOMETRE, seconds: (time - from) / 1000 });
      from = time;
    }
    meters += step;
  });
  const rest = meters - splits.length * KILOMETRE;
  if (rest >= SHORTEST_REST) splits.push({ km: splits.length + 1, meters: rest, seconds: (last - from) / 1000 });
  return splits;
}
