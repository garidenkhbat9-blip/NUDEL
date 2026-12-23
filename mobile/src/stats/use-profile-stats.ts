import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useScreenActive } from '@/hooks/use-screen-active';
import { useRunsVersion } from './runs-version';
import { getProfileSource } from '@/location/run-storage';
import { buildProfileStats, type ProfileStats } from './profile-stats';

type Route = { latitude: number; longitude: number }[];

/** Re-read every time the Profile screen comes into view. */
export function useProfileStats() {
  const active = useScreenActive();
  const version = useRunsVersion();
  const [stats, setStats] = useState<ProfileStats>(() => buildProfileStats({ runs: [], territoryTotal: 0 }, Date.now()));
  /** When the numbers were read; dates on screen are relative to it. */
  const [now, setNow] = useState(() => Date.now());
  const [routes, setRoutes] = useState<Map<string, Route>>(() => new Map());

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    let cancelled = false;
    void getProfileSource().then(source => {
      if (cancelled) return;
      const readAt = Date.now();
      setNow(readAt);
      setStats(buildProfileStats(source, readAt));
      setRoutes(source.routes);
    }).catch(() => {
      // The Run screen opens the same database and reports this failure there.
    });
    return () => { cancelled = true; };
  }, [active, version]);

  return { stats, routes, now };
}
