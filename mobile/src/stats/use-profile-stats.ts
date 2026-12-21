import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useScreenActive } from '@/hooks/use-screen-active';
import { getProfileSource } from '@/location/run-storage';
import { buildProfileStats, type ProfileStats } from './profile-stats';

type Route = { latitude: number; longitude: number }[];

/** Re-read every time the Profile screen comes into view. */
export function useProfileStats() {
  const active = useScreenActive();
  const [stats, setStats] = useState<ProfileStats>(() => buildProfileStats({ runs: [], territoryTotal: 0 }, Date.now()));
  const [routes, setRoutes] = useState<Map<string, Route>>(() => new Map());

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    let cancelled = false;
    void getProfileSource().then(source => {
      if (cancelled) return;
      setStats(buildProfileStats(source, Date.now()));
      setRoutes(source.routes);
    }).catch(() => {
      // The Run screen opens the same database and reports this failure there.
    });
    return () => { cancelled = true; };
  }, [active]);

  return { stats, routes };
}
