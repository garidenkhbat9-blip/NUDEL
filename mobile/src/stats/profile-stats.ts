/** Profile totals and the run list. Pure; days in Ulaanbaatar time like home-stats. */
import { computeBadges, type Badge } from './badges';
import { relativeDay, runTitleUB, ubDay, type StatsRun } from './home-stats';

const UB_OFFSET_MS = 8 * 3_600_000;

export type ProfileRun = StatsRun & { fresh: number | null };

export type ProfileStats = {
  totalMeters: number;
  runCount: number;
  territoryTotal: number;
  longestMeters: number;
  longestStreakDays: number;
  since: string;
  badges: Badge[];
  runs: {
    id: string; startedAt: number; title: string; when: string; meters: number;
    seconds: number; paceSecondsPerKm: number | null; fresh: number | null;
  }[];
};

/** The longest run of consecutive Ulaanbaatar days with at least one run, ever. */
export function longestStreak(runs: readonly { started_at: number }[]): number {
  const days = [...new Set(runs.map(run => ubDay(run.started_at)))].sort((a, b) => a - b);
  let best = 0;
  let current = 0;
  days.forEach((day, index) => {
    current = index > 0 && day === days[index - 1] + 1 ? current + 1 : 1;
    best = Math.max(best, current);
  });
  return best;
}

/** "11-р сараас хойш гүйж байна"; the year is named when it is not this year. */
export function sinceLabel(firstRunAt: number | null, now: number): string {
  if (firstRunAt === null) return 'Эхний гүйлтээ хүлээж байна';
  const first = new Date(firstRunAt + UB_OFFSET_MS);
  const year = new Date(now + UB_OFFSET_MS).getUTCFullYear();
  const month = `${first.getUTCMonth() + 1}-р сараас`;
  return `${first.getUTCFullYear() === year ? month : `${first.getUTCFullYear()} оны ${month}`} хойш гүйж байна`;
}

/** Seconds per kilometre, or null when the run is too short to mean anything. */
export function runPace(meters: number, seconds: number): number | null {
  if (!(meters > 0) || !(seconds > 0)) return null;
  return seconds / (meters / 1000);
}

export function buildProfileStats(source: { runs: readonly ProfileRun[]; territoryTotal: number }, now: number): ProfileStats {
  const runs = source.runs
    .filter(run => run.status !== 'active' && Number.isFinite(run.started_at))
    .slice()
    .sort((a, b) => b.started_at - a.started_at);
  const totalMeters = runs.reduce((sum, run) => sum + Math.max(0, run.distance), 0);
  const longestStreakDays = longestStreak(runs);
  const territoryTotal = Math.max(0, source.territoryTotal);
  return {
    totalMeters,
    runCount: runs.length,
    territoryTotal,
    longestMeters: runs.reduce((best, run) => Math.max(best, run.distance), 0),
    longestStreakDays,
    since: sinceLabel(runs.length ? runs[runs.length - 1].started_at : null, now),
    badges: computeBadges({ runCount: runs.length, totalMeters, longestStreakDays, territoryTotal }),
    runs: runs.map(run => ({
      id: run.id,
      startedAt: run.started_at,
      title: runTitleUB(run.started_at),
      when: relativeDay(run.started_at, now),
      meters: run.distance,
      seconds: Math.max(0, run.duration),
      paceSecondsPerKm: runPace(run.distance, run.duration),
      fresh: run.fresh,
    })),
  };
}
