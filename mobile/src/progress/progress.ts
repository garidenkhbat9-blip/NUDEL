import { distanceBetweenRoutePoints } from '@/location/route-recording';
import { RUNNERS, type Content, type GameEvent, type Mission, type Reward } from './content';

/** What the runs on this phone have earned. Pure: `settle` can be repeated and changes nothing the second time. */
export type ProgressRun = { id: string; started_at: number; distance: number; duration: number; fresh: number | null };
/** `<runner>:<look>` */
export type LookKey = string;
export const lookKey = (runner: string, look: number): LookKey => `${runner}:${look}`;

export type Progress = {
  /** Kilometre multiplier each run got from an event; kept because a finished event leaves the published file. */
  bonus: Record<string, number>;
  /** When each mission was completed, and until which run (start time) it has been checked. */
  missions: Record<string, number>;
  checked: Record<string, number>;
  events: Record<string, number>;
  /** Looks unlocked for good: deleting a run or raising the kilometres never takes one back. */
  looks: LookKey[];
  /** Unlocked but not yet shown to the runner. */
  celebrate: LookKey[];
};
export const emptyProgress = (): Progress => ({ bonus: {}, missions: {}, checked: {}, events: {}, looks: [], celebrate: [] });

export function parseProgress(json: string | null): Progress | null {
  try {
    const value = JSON.parse(json ?? 'null') as Partial<Progress> | null;
    if (!value || !Array.isArray(value.looks)) return null;
    return { ...emptyProgress(), ...value, celebrate: Array.isArray(value.celebrate) ? value.celebrate : [] };
  } catch { return null; }
}

/** Faster than 2:30 per kilometre on average is a car or a bus, not a run. */
const FASTEST_PACE = 150;
export function countedMeters(run: ProgressRun): number {
  const meters = Math.max(0, run.distance);
  return run.duration > 0 && run.duration / (meters / 1000 || Infinity) >= FASTEST_PACE ? meters
    // A run without a usable time counts only when it is too short to matter.
    : meters < 50 ? meters : 0;
}

/** Kilometres towards unlocking, with event bonuses. */
export const progressKm = (runs: readonly ProgressRun[], progress: Progress) =>
  runs.reduce((sum, run) => sum + countedMeters(run) * (progress.bonus[run.id] ?? 1), 0) / 1000;

const during = (run: ProgressRun, event: GameEvent) => run.started_at >= event.startsAt && run.started_at < event.endsAt;
export const isLive = (event: GameEvent, now: number) => now >= event.startsAt && now < event.endsAt;
/** Plain kilometres run during the event: its goal is never made easier by its own bonus. */
export const eventKm = (event: GameEvent, runs: readonly ProgressRun[]) =>
  runs.filter(run => during(run, event)).reduce((sum, run) => sum + countedMeters(run), 0) / 1000;

const eventsOf = (mission: Mission, content: Content) => content.events.filter(event => event.missionIds.includes(mission.id));
/** Missions without an event are always open; the others only while one of their events runs. */
export const isOpen = (mission: Mission, content: Content, now: number) => {
  const events = eventsOf(mission, content);
  return !events.length || events.some(event => isLive(event, now));
};

type Point = { latitude: number; longitude: number };
/** Metres from a point to the line between two route points: a runner passes between GPS fixes. */
function metresToLine(target: Point, from: Point, to: Point): number {
  const scale = Math.cos(target.latitude * Math.PI / 180);
  const x = (point: Point) => (point.longitude - target.longitude) * scale, y = (point: Point) => point.latitude - target.latitude;
  const dx = x(to) - x(from), dy = y(to) - y(from), length = dx * dx + dy * dy;
  const at = length ? Math.min(1, Math.max(0, -(x(from) * dx + y(from) * dy) / length)) : 0;
  return distanceBetweenRoutePoints(target, {
    latitude: from.latitude + (to.latitude - from.latitude) * at, longitude: from.longitude + (to.longitude - from.longitude) * at,
  });
}
/** How many of the mission's points a route reached (in order, when the mission asks for it). `segments` are cut at pauses. */
export function visitedPoints(mission: Mission, segments: readonly (readonly Point[])[]): number {
  const left = mission.points.map(point => ({ latitude: point.lat, longitude: point.lng }));
  for (const segment of segments) segment.forEach((point, index) => {
    const from = segment[index - 1] ?? point;
    const reached = (target: Point) => metresToLine(target, from, point) <= mission.radius;
    if (mission.ordered) { while (left.length && reached(left[0])) left.shift(); }
    else for (let i = left.length - 1; i >= 0; i--) if (reached(left[i])) left.splice(i, 1);
  });
  return mission.points.length - left.length;
}

export type Unlock = { looks: LookKey[]; missions: Mission[]; events: GameEvent[] };

/**
 * Applies the finished runs to the progress. `routeOf` is asked only for runs a "visit" mission
 * still has to look at. A mission counts runs started after this phone first saw it.
 */
export async function settle(
  before: Progress | null,
  runs: readonly ProgressRun[],
  content: Content,
  now: number,
  routeOf: (runId: string) => Promise<readonly (readonly Point[])[]>,
  keep: readonly LookKey[] = [],
): Promise<{ progress: Progress; earned: Unlock }> {
  const next: Progress = structuredCopy(before ?? emptyProgress());
  const earned: Unlock = { looks: [], missions: [], events: [] };
  const rewards: Reward[] = [];

  for (const run of runs) {
    if (next.bonus[run.id]) continue;
    const bonus = Math.max(1, ...content.events.filter(event => during(run, event)).map(event => event.kmBonus));
    if (bonus > 1) next.bonus[run.id] = bonus;
  }

  const oldest = [...runs].sort((a, b) => a.started_at - b.started_at);
  for (const mission of content.missions) {
    if (next.missions[mission.id]) continue;
    const events = eventsOf(mission, content);
    // An event says when its missions began, so its runs count even if the phone was offline then.
    const since = next.checked[mission.id] ??= events.length ? Math.min(...events.map(event => event.startsAt)) - 1 : now;
    for (const run of oldest.filter(item => item.started_at > since)) {
      next.checked[mission.id] = run.started_at;
      if (events.length && !events.some(event => during(run, event))) continue;
      const done = mission.kind === 'distance' ? countedMeters(run) >= mission.target * 1000
        : mission.kind === 'territory' ? countedMeters(run) > 0 && (run.fresh ?? 0) >= mission.target
          : countedMeters(run) > 0 && visitedPoints(mission, await routeOf(run.id)) === mission.points.length;
      if (!done) continue;
      next.missions[mission.id] = run.started_at;
      earned.missions.push(mission); rewards.push(mission.reward);
      break;
    }
  }

  for (const event of content.events) {
    if (next.events[event.id] || !event.goalKm || eventKm(event, runs) < event.goalKm) continue;
    next.events[event.id] = now;
    earned.events.push(event); rewards.push(event.reward);
  }

  const km = progressKm(runs, next), owned = new Set(next.looks);
  const reached = [
    ...RUNNERS.flatMap(runner => (content.rules[runner.id] ?? runner.km).flatMap((need, look) => km >= need ? [lookKey(runner.id, look)] : [])),
    ...rewards.flatMap(reward => reward ? [lookKey(reward.runner, reward.look)] : []), ...keep,
  ];
  for (const key of reached) if (!owned.has(key)) { owned.add(key); earned.looks.push(key); }
  next.looks = [...owned];
  // The first time, what is already open is simply open.
  if (before) next.celebrate = [...new Set([...next.celebrate, ...earned.looks])]; else earned.looks = [];
  return { progress: next, earned };
}
const structuredCopy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The runner that opens next by kilometres; null when everyone is open. */
export function nextRunner(content: Content, progress: Progress, km: number) {
  const open = RUNNERS.filter(runner => !isRunnerOpen(progress, runner.id))
    .map(runner => ({ runner, need: content.rules[runner.id]?.[0] ?? runner.km[0] })).sort((a, b) => a.need - b.need);
  const next = open[0];
  if (!next) return null;
  // The bar runs from the last unlock, so it moves on every run even at 100 km.
  const from = Math.max(0, ...Object.values(content.rules).map(km => km[0]).filter(need => need < next.need));
  return { ...next, left: Math.max(0, next.need - km), done: Math.min(1, Math.max(0, (km - from) / Math.max(0.001, next.need - from))) };
}
export const isLookOpen = (progress: Progress, runner: string, look: number) => progress.looks.includes(lookKey(runner, look));
export const isRunnerOpen = (progress: Progress, runner: string) => progress.looks.some(key => key.startsWith(`${runner}:`));
