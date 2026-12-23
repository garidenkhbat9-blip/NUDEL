/** Month, streak and run-to-run comparisons for Home, Profile and the summary. Pure; Ulaanbaatar days. */
import type { Badge, BadgeInput } from './badges';
import { runStreak, ubDay, ubWeekday, WEEKDAY_SHORT } from './home-stats';

const DAY_MS = 86_400_000;
const UB_OFFSET_MS = 8 * 3_600_000;
/** A shorter run says little about how fast someone is. */
const BEST_PACE_MIN_METERS = 1000;
/** Runs this long count towards the average pace, so a phone left recording at home does not. */
export const PACE_MIN_METERS = 500;

export type TrendRun = {
  id: string; startedAt: number; meters: number; seconds: number;
  paceSecondsPerKm: number | null; fresh: number | null;
};
export type Trends = {
  /** `line` is the running total at the end of each day so far; `change` compares with the same days last month. */
  month: { meters: number; runs: number; change: number | null; line: number[] };
  /** The newest runs with a pace, oldest first. */
  paces: { id: string; label: string; pace: number }[];
  /** Average over those runs; null without one. */
  pace: number | null;
  bestPace: number | null;
  streakDays: number;
  /** `offset`: empty cells before the 1st, weeks starting on Monday. */
  calendar: { title: string; offset: number; days: { day: number; ran: boolean; today: boolean; future: boolean }[]; active: number };
};

const ubDate = (ms: number) => new Date(ms + UB_OFFSET_MS);
const shortDate = (ms: number) => `${ubDate(ms).getUTCMonth() + 1}/${ubDate(ms).getUTCDate()}`;

/** `runs` is newest first, as buildProfileStats returns it. */
export function buildTrends(runs: readonly TrendRun[], now: number): Trends {
  const date = ubDate(now), year = date.getUTCFullYear(), month = date.getUTCMonth(), today = date.getUTCDate();
  const first = Date.UTC(year, month, 1) / DAY_MS, previousFirst = Date.UTC(year, month - 1, 1) / DAY_MS;
  const inDays = (from: number, count: number) => runs.filter(run => {
    const day = ubDay(run.startedAt);
    return day >= from && day < from + count;
  });
  const total = (list: readonly TrendRun[]) => list.reduce((sum, run) => sum + Math.max(0, run.meters), 0);

  const current = inDays(first, today), meters = total(current);
  const before = total(inDays(previousFirst, Math.min(today, first - previousFirst)));
  let sum = 0;
  const line = Array.from({ length: today }, (_, index) => (sum += total(current.filter(run => ubDay(run.startedAt) === first + index))));

  const ranOn = new Set(runs.map(run => ubDay(run.startedAt)));
  const length = Date.UTC(year, month + 1, 1) / DAY_MS - first;
  const days = Array.from({ length }, (_, index) => ({
    day: index + 1, ran: ranOn.has(first + index), today: index + 1 === today, future: index + 1 > today,
  }));
  const fast = runs.filter(run => run.paceSecondsPerKm !== null && run.meters >= BEST_PACE_MIN_METERS).map(run => run.paceSecondsPerKm!);

  const paced = runs.filter(run => run.paceSecondsPerKm !== null && run.meters >= PACE_MIN_METERS);

  return {
    month: { meters, runs: current.length, change: before > 0 ? Math.round((meters / before - 1) * 100) : null, line },
    paces: paced.slice(0, 7).reverse()
      .map(run => ({ id: run.id, label: WEEKDAY_SHORT[ubWeekday(ubDay(run.startedAt))], pace: run.paceSecondsPerKm! })),
    pace: paced.length ? paced.reduce((sum, run) => sum + run.seconds, 0) / (total(paced) / 1000) : null,
    bestPace: fast.length ? Math.min(...fast) : null,
    streakDays: runStreak(runs.map(run => ({ id: run.id, started_at: run.startedAt, distance: run.meters, duration: run.seconds, status: 'completed' })), now),
    calendar: { title: `${year} оны ${month + 1}-р сар`, offset: ubWeekday(first), days, active: days.filter(day => day.ran && !day.future).length },
  };
}

export type RunComparison = {
  /** Against the run before it; null without one. Positive pace means faster. */
  meters: number | null;
  paceSeconds: number | null;
  /** Up to five runs ending with this one, oldest first. */
  recent: { id: string; label: string; meters: number; pace: number | null; fresh: number | null; current: boolean }[];
};

/** Empty until the run shows up in the saved list. */
export function compareRun(runs: readonly TrendRun[], startedAt: number): RunComparison {
  const index = runs.findIndex(run => run.startedAt === startedAt);
  if (index < 0) return { meters: null, paceSeconds: null, recent: [] };
  const run = runs[index], before = runs[index + 1];
  return {
    meters: before ? run.meters - before.meters : null,
    paceSeconds: before && before.paceSecondsPerKm !== null && run.paceSecondsPerKm !== null ? before.paceSecondsPerKm - run.paceSecondsPerKm : null,
    recent: runs.slice(index, index + 5).reverse().map(item => ({
      id: item.id, label: shortDate(item.startedAt), meters: item.meters, pace: item.paceSecondsPerKm, fresh: item.fresh, current: item.id === run.id,
    })),
  };
}

/** Morning, day or evening by the Ulaanbaatar clock. */
export function greeting(now: number): string {
  const hour = ubDate(now).getUTCHours();
  return hour >= 5 && hour < 11 ? 'Өглөөний мэнд,' : hour >= 11 && hour < 17 ? 'Өдрийн мэнд,' : 'Оройн мэнд,';
}

/** How far each badge is, for the ones still to earn. */
export function badgeProgress(id: Badge['id'], totals: BadgeInput): { done: number; label: string } {
  const [value, target, unit] = {
    'first-run': [totals.runCount, 1, 'гүйлт'],
    'fifty-km': [Math.floor(totals.totalMeters / 1000), 50, 'км'],
    'seven-day-streak': [totals.longestStreakDays, 7, 'өдөр'],
    'hundred-cells': [totals.territoryTotal, 100, 'нутаг'],
  }[id] as [number, number, string];
  return { done: Math.min(1, value / target), label: `${Math.min(value, target)}/${target} ${unit}` };
}
