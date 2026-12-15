import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getRecentRuns } from '@/location/run-storage';
import { elapsedSecondsSince } from '@/location/run-time';
import { useScreenActive } from './use-screen-active';

/**
 * Read-only view of the run being recorded, for screens that do not record.
 * One single-row read per focus: a new run is refused while another is active,
 * so an active run is always the newest row. Recording stays in useRunRecording.
 */
export function useActiveRun() {
  const screenActive = useScreenActive();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!screenActive || Platform.OS === 'web') return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    void getRecentRuns(1).then(([latest]) => {
      if (cancelled) return;
      if (latest?.status !== 'active') { setStartedAt(null); return; }
      const tick = () => setElapsedSeconds(elapsedSecondsSince(latest.started_at, Date.now()));
      tick();
      setStartedAt(latest.started_at);
      timer = setInterval(tick, 1000);
    }).catch(() => {
      // The Run screen opens the same database and reports this failure there.
      if (!cancelled) setStartedAt(null);
    });
    return () => { cancelled = true; clearInterval(timer); };
  }, [screenActive]);

  return { active: startedAt !== null, elapsedSeconds };
}
