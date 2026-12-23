/**
 * Home screen numbers, from saved runs and captured territory. Pure: every
 * function takes `now` and the rows, so the result can be tested without a phone.
 *
 * Days and weeks are counted in Asia/Ulaanbaatar time (UTC+8, no daylight
 * saving since 2017), whatever timezone the phone is set to. A week starts on Monday.
 */

const DAY_MS = 86_400_000;
const UB_OFFSET_MS = 8 * 3_600_000;
export const WEEKLY_RUN_GOAL = 3;

const WEEKDAYS = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'] as const;
export const WEEKDAY_SHORT = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'] as const;

export type StatsRun = {
  id: string;
  started_at: number;
  distance: number;
  duration: number;
  status: string;
};

export type HomeStatsSource = {
  /** Finished runs (completed or interrupted), any order. */
  runs: readonly StatsRun[];
  /** Every cell captured on this device. */
  territoryTotal: number;
  /** Cells first captured since this week's Monday. */
  territoryThisWeek: number;
  /** Cells the newest run captured first; null when it was never counted. */
  lastRunFresh: number | null;
};

export type WeekDay = { label: string; meters: number; today: boolean; future: boolean };

export type HomeStats = {
  dateLabel: string;
  territoryTotal: number;
  territoryThisWeek: number;
  week: { meters: number; runs: number; seconds: number; days: WeekDay[] };
  streakDays: number;
  /** Seconds per km over every finished run; null without distance. */
  paceSecondsPerKm: number | null;
  goal: { done: number; target: number };
  lastRun: null | {
    id: string;
    title: string;
    when: string;
    meters: number;
    seconds: number;
    fresh: number | null;
  };
};

/** Days since 1970-01-01 in Ulaanbaatar. */
export function ubDay(ms: number): number {
  return Math.floor((ms + UB_OFFSET_MS) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday. 1970-01-01 was a Thursday. */
export function ubWeekday(day: number): number {
  return (((day + 3) % 7) + 7) % 7;
}

/** The instant this Ulaanbaatar week began: Monday 00:00. */
export function ubWeekStart(now: number): number {
  const today = ubDay(now);
  return (today - ubWeekday(today)) * DAY_MS - UB_OFFSET_MS;
}

function ubHour(ms: number): number {
  return new Date(ms + UB_OFFSET_MS).getUTCHours();
}

/** "Мягмар, 12-р сарын 15" */
export function formatHomeDate(now: number): string {
  const date = new Date(now + UB_OFFSET_MS);
  return `${WEEKDAYS[ubWeekday(ubDay(now))]}, ${date.getUTCMonth() + 1}-р сарын ${date.getUTCDate()}`;
}

/** "Мягмар, 12-р сарын 15 · 18:42" in Ulaanbaatar time. */
export function formatRunStartUB(startedAt: number): string {
  const date = new Date(startedAt + UB_OFFSET_MS);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${formatHomeDate(startedAt)} · ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`;
}

/** Names a run after the Ulaanbaatar hour it started. */
export function runTitleUB(startedAt: number): string {
  const hour = ubHour(startedAt);
  if (hour >= 5 && hour < 11) return 'Өглөөний гүйлт';
  if (hour >= 11 && hour < 17) return 'Өдрийн гүйлт';
  if (hour >= 17 && hour < 22) return 'Оройн гүйлт';
  return 'Шөнийн гүйлт';
}

/** "Өнөөдөр", "Өчигдөр", a weekday within the week, else "12/14". */
export function relativeDay(startedAt: number, now: number): string {
  const ago = ubDay(now) - ubDay(startedAt);
  if (ago <= 0) return 'Өнөөдөр';
  if (ago === 1) return 'Өчигдөр';
  if (ago < 7) return WEEKDAYS[ubWeekday(ubDay(startedAt))];
  const date = new Date(startedAt + UB_OFFSET_MS);
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}

/** Slower than an hour per kilometre is a phone standing still, not a pace. */
const SLOWEST_PACE = 3600;

/** 372 → "6′12″" */
export function formatPace(secondsPerKm: number | null): string {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0 || secondsPerKm > SLOWEST_PACE) return '—';
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}′${String(total % 60).padStart(2, '0')}″`;
}

/** 4500 → "1 ц 15 мин", 900 → "15 мин" */
export function formatHoursMinutes(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} ц ${minutes % 60} мин` : `${minutes} мин`;
}

/** 5200 → "5.2", 0 → "0" */
export function formatKm(meters: number): string {
  const km = Math.max(0, meters) / 1000;
  if (km === 0) return '0';
  return km < 10 ? km.toFixed(1) : km.toFixed(0);
}

/** Short distances read in metres: 162 → 162 м, 5200 → 5.2 км. */
export function formatDistance(meters: number): { value: string; unit: 'м' | 'км' } {
  const whole = Math.round(Math.max(0, meters));
  return whole > 0 && whole < 1000 ? { value: String(whole), unit: 'м' } : { value: formatKm(whole), unit: 'км' };
}

/** Consecutive running days that end today, or yesterday if today is still open. */
export function runStreak(runs: readonly StatsRun[], now: number): number {
  const days = new Set(runs.map(run => ubDay(run.started_at)));
  const today = ubDay(now);
  let day = days.has(today) ? today : today - 1;
  let streak = 0;
  while (days.has(day)) { streak += 1; day -= 1; }
  return streak;
}

export function buildHomeStats(source: HomeStatsSource, now: number): HomeStats {
  const runs = source.runs.filter(run => run.status !== 'active' && Number.isFinite(run.started_at));
  const today = ubDay(now);
  const monday = today - ubWeekday(today);
  const thisWeek = runs.filter(run => {
    const day = ubDay(run.started_at);
    return day >= monday && day <= today;
  });

  const days: WeekDay[] = WEEKDAY_SHORT.map((label, index) => ({
    label,
    meters: thisWeek
      .filter(run => ubDay(run.started_at) === monday + index)
      .reduce((sum, run) => sum + Math.max(0, run.distance), 0),
    today: monday + index === today,
    future: monday + index > today,
  }));

  const totalMeters = runs.reduce((sum, run) => sum + Math.max(0, run.distance), 0);
  const totalSeconds = runs.reduce((sum, run) => sum + Math.max(0, run.duration), 0);
  const newest = runs.reduce<StatsRun | null>(
    (latest, run) => (!latest || run.started_at > latest.started_at ? run : latest), null,
  );

  return {
    dateLabel: formatHomeDate(now),
    territoryTotal: Math.max(0, source.territoryTotal),
    territoryThisWeek: Math.max(0, source.territoryThisWeek),
    week: {
      meters: thisWeek.reduce((sum, run) => sum + Math.max(0, run.distance), 0),
      runs: thisWeek.length,
      seconds: thisWeek.reduce((sum, run) => sum + Math.max(0, run.duration), 0),
      days,
    },
    streakDays: runStreak(runs, now),
    paceSecondsPerKm: totalMeters >= 10 ? totalSeconds / (totalMeters / 1000) : null,
    goal: { done: Math.min(thisWeek.length, WEEKLY_RUN_GOAL), target: WEEKLY_RUN_GOAL },
    lastRun: newest && {
      id: newest.id,
      title: runTitleUB(newest.started_at),
      when: relativeDay(newest.started_at, now),
      meters: newest.distance,
      seconds: newest.duration,
      fresh: source.lastRunFresh,
    },
  };
}

export type RoutePoint = { latitude: number; longitude: number };

/**
 * An SVG path that fits a route into a size×size square, keeping its shape.
 * Empty when there are fewer than two points.
 */
export function routeThumbnailPath(route: readonly RoutePoint[], size: number, padding = 8): string {
  if (route.length < 2) return '';
  const meanLat = route.reduce((sum, point) => sum + point.latitude, 0) / route.length;
  const xScale = Math.cos((meanLat * Math.PI) / 180);
  const xs = route.map(point => point.longitude * xScale);
  const ys = route.map(point => -point.latitude);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(maxX - minX, maxY - minY);
  if (span === 0) return '';
  const inner = size - padding * 2;
  const scale = inner / span;
  const offsetX = padding + (inner - (maxX - minX) * scale) / 2;
  const offsetY = padding + (inner - (maxY - minY) * scale) / 2;
  return xs.map((x, index) => {
    const px = (offsetX + (x - minX) * scale).toFixed(1);
    const py = (offsetY + (ys[index] - minY) * scale).toFixed(1);
    return `${index ? 'L' : 'M'}${px} ${py}`;
  }).join(' ');
}
