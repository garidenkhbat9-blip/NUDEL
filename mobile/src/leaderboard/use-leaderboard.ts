import { useHomeStats } from '@/stats/use-home-stats';

export type LeaderboardPeriod = 'week' | 'all';

export type LeaderboardEntry = {
  rank: number;
  name: string;
  cells: number;
  isMe: boolean;
};

/**
 * Rankings for a period. There is no server yet, so this returns only the
 * player's own row, counted on this phone: cells first captured this week, or
 * every cell held. Other players arrive when Supabase is connected here.
 */
export function useLeaderboard(period: LeaderboardPeriod): { entries: LeaderboardEntry[]; me: LeaderboardEntry } {
  const { stats } = useHomeStats();
  const me: LeaderboardEntry = {
    rank: 1,
    name: 'Та',
    cells: period === 'week' ? stats.territoryThisWeek : stats.territoryTotal,
    isMe: true,
  };
  return { entries: [me], me };
}
