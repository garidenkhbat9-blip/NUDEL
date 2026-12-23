import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useScreenActive } from '@/hooks/use-screen-active';
import { useRunsVersion } from './runs-version';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { getHomeStatsSource } from '@/location/run-storage';
import { buildHomeStats, type HomeStats } from './home-stats';

const EMPTY = { runs: [], territoryTotal: 0, territoryThisWeek: 0, lastRunFresh: null } as const;

/**
 * Re-read every time the screen comes into view. A run is only saved from the
 * Run screen, so returning here after saving always shows it.
 */
export function useHomeStats() {
  const active = useScreenActive();
  const version = useRunsVersion();
  const [stats, setStats] = useState<HomeStats>(() => buildHomeStats(EMPTY, Date.now()));
  const [route, setRoute] = useState<RecordedRoutePoint[]>([]);

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    let cancelled = false;
    const now = Date.now();
    void getHomeStatsSource(now).then(source => {
      if (cancelled) return;
      setStats(buildHomeStats(source, now));
      setRoute(source.lastRunRoute);
    }).catch(() => {
      // The Run screen opens the same database and reports this failure there.
    });
    return () => { cancelled = true; };
  }, [active, version]);

  return { stats, route };
}
