import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  startBackgroundRunTracking,
  stopBackgroundRunTracking,
} from '@/location/background-location-task';
import {
  appendLocationToStoredActiveRun,
  captureStoredRunTerritory,
  completeStoredRun,
  createStoredRun,
  getRecentRuns,
  getRecoverableRun,
  getStoredRun,
  deleteStoredRun,
  getStoredRunTerritory,
  pauseStoredRun,
  resumeStoredRun,
} from '@/location/run-storage';
import type { RunTerritory } from '@/territory/territory-storage-core';
import type { RecordedRoutePoint, RunPause } from '@/location/route-recording';
import { settleRuns } from '@/progress/store';
import { runsChanged } from '@/stats/runs-version';
import type { StoredRun } from '@/location/run-storage-core';
import { runSplits } from '@/location/run-splits';
import { elapsedSecondsSince, pausedMs } from '@/location/run-time';
import { within } from '@/location/within';
import { deleteCloudRun, requestCloudSync } from '@/sync/activity-sync';
import { useForegroundLocation } from './use-foreground-location';

const STOP_GPS_LIMIT_MS = 3000;
const SAVE_LIMIT_MS = 10_000;
const REFRESH_LIMIT_MS = 3000;

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Run recording could not be started.';
}

function backgroundWarning(error: unknown) {
  return `Background GPS is off: ${messageOf(error)} Your run is still recording. Keep NUDEL open with the screen on, or the route will have gaps.`;
}

async function requireBackgroundPermission() {
  let background = await Location.getBackgroundPermissionsAsync();
  if (!background.granted && background.canAskAgain) {
    background = await Location.requestBackgroundPermissionsAsync();
  }
  if (!background.granted) throw new Error('Background location permission is not enabled.');
}

const runningSeconds = (startedAt: number, pauses: readonly RunPause[], now: number) =>
  elapsedSecondsSince(startedAt, now - pausedMs(pauses, now));

export function useRunRecording() {
  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const operationInProgress = useRef(false);
  // Separate, so a slow GPS retry can never block Stop.
  const retryInProgress = useRef(false);
  const runId = useRef<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const backgroundStarted = useRef(false);
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  /** While a pause is being saved, a read of the old state must not undo it on screen. */
  const pausing = useRef(false);
  const [hasSession, setHasSession] = useState(false);
  const [route, setRoute] = useState<readonly RecordedRoutePoint[]>([]);
  const routeRef = useRef<readonly RecordedRoutePoint[]>([]);
  const [pauses, setPauses] = useState<readonly RunPause[]>([]);
  const pausesRef = useRef<readonly RunPause[]>([]);
  const showPauses = useCallback((next: readonly RunPause[]) => { pausesRef.current = next; setPauses(next); }, []);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savedRuns, setSavedRuns] = useState<StoredRun[]>([]);
  // The territory of the run on display; null until it has been counted.
  const [territory, setTerritory] = useState<RunTerritory | null>(null);
  const [initialized, setInitialized] = useState(Platform.OS === 'web');
  const [busy, setBusy] = useState(false);
  const [recordingError, setRecordingError] = useState<string | null>(
    Platform.OS === 'web' ? 'Saved background run recording is available in the NUDEL mobile app.' : null,
  );
  const location = useForegroundLocation({ enabled: recording });
  const retryForeground = location.retry;

  const showRun = useCallback((run: {
    id: string;
    started_at: number;
    distance: number;
    duration: number;
    status: string;
    route: RecordedRoutePoint[];
    pauses: RunPause[];
  }) => {
    runId.current = run.id;
    setShownRunId(run.id);
    startedAt.current = run.started_at;
    setRunStartedAt(run.started_at);
    routeRef.current = run.route;
    setRoute(run.route);
    setDistanceMeters(run.distance);
    showPauses(run.pauses);
    setElapsedSeconds(run.status === 'active'
      ? runningSeconds(run.started_at, run.pauses, Date.now())
      : run.duration);
    setHasSession(true);
    setTerritory(current => current?.runId === run.id ? current : null);
  }, [showPauses]);

  const refreshSavedRuns = useCallback(async () => {
    setSavedRuns(await getRecentRuns(8));
  }, []);

  const refreshCurrentRun = useCallback(async () => {
    const id = runId.current;
    if (!id) return;
    const known = pausesRef.current;
    const current = await getStoredRun(id);
    if (current && !pausing.current && pausesRef.current === known && runId.current === id) showRun(current);
  }, [showRun]);

  useEffect(() => {
    let active = true;
    if (Platform.OS === 'web') return () => { active = false; };

    void (async () => {
      try {
        const [recovered, recent] = await Promise.all([getRecoverableRun(), getRecentRuns(8)]);
        if (!active) return;
        setSavedRuns(recent);
        if (recovered) {
          showRun(recovered);
          recordingRef.current = true;
          setRecording(true);
          const [foreground, background, services] = await Promise.all([
            Location.getForegroundPermissionsAsync(),
            Location.getBackgroundPermissionsAsync(),
            Location.hasServicesEnabledAsync(),
          ]);
          if (foreground.granted && background.granted && services) {
            try {
              await startBackgroundRunTracking();
              // The recovered run may have been stopped while GPS was starting.
              if (recordingRef.current) backgroundStarted.current = true;
              else await stopBackgroundRunTracking();
            } catch (error) {
              if (active && recordingRef.current) setRecordingError(backgroundWarning(error));
            }
          } else if (active && recordingRef.current) {
            setRecordingError('This unfinished run was recovered, but background GPS needs location permission and enabled location services.');
          }
        }
      } catch (error) {
        if (active) setRecordingError(`Could not recover saved runs: ${messageOf(error)}`);
      } finally {
        if (active) setInitialized(true);
      }
    })();

    return () => { active = false; };
  }, [showRun]);

  useEffect(() => {
    if (!recording || startedAt.current === null) return;
    const updateElapsed = () => {
      if (startedAt.current !== null) {
        setElapsedSeconds(runningSeconds(startedAt.current, pausesRef.current, Date.now()));
      }
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    const reading = location.location;
    if (!recording || !reading || location.status !== 'ready') return;
    let cancelled = false;
    void (async () => {
      try {
        const saved = await appendLocationToStoredActiveRun(
          reading.latitude,
          reading.longitude,
          reading.accuracy,
          reading.timestamp,
          reading.speed,
        );
        if (saved?.inserted && !cancelled) await refreshCurrentRun();
      } catch (error) {
        if (!cancelled) setRecordingError(`Could not save this GPS point: ${messageOf(error)}`);
      }
    })();
    return () => { cancelled = true; };
  }, [location.location, location.status, recording, refreshCurrentRun]);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      void refreshCurrentRun().catch(error => {
        setRecordingError(`Could not refresh the saved route: ${messageOf(error)}`);
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [recording, refreshCurrentRun]);

  const start = useCallback(async () => {
    if (recordingRef.current || operationInProgress.current || busy || !initialized) return false;
    if (Platform.OS === 'web') {
      setRecordingError('Background run recording requires the NUDEL mobile app.');
      return false;
    }
    operationInProgress.current = true;
    setBusy(true);
    setRecordingError(null);
    try {
      let foreground = await Location.getForegroundPermissionsAsync();
      if (!foreground.granted && foreground.canAskAgain) {
        foreground = await Location.requestForegroundPermissionsAsync();
      }
      if (!foreground.granted) throw new Error('Foreground location permission was denied.');
      if (!await Location.hasServicesEnabledAsync()) {
        throw new Error('Turn on device location services and try again.');
      }

      // Background GPS is optional: without it (Expo Go, permission denied) the
      // timer and foreground GPS still record while the app is open.
      let warning: string | null = null;
      try {
        await requireBackgroundPermission();
      } catch (error) {
        warning = backgroundWarning(error);
      }

      const id = `run-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const started = Date.now();
      await createStoredRun(id, started);
      backgroundStarted.current = false;
      if (!warning) {
        try {
          await startBackgroundRunTracking();
          backgroundStarted.current = true;
        } catch (error) {
          warning = backgroundWarning(error);
        }
      }

      runId.current = id;
      setShownRunId(id);
      startedAt.current = started;
      setRunStartedAt(started);
      recordingRef.current = true;
      routeRef.current = [];
      setRoute([]);
      showPauses([]);
      setTerritory(null);
      setDistanceMeters(0);
      setElapsedSeconds(0);
      setHasSession(true);
      setRecording(true);
      setRecordingError(warning);
      // Not awaited: the run is already recording, and Stop must be available now.
      void refreshSavedRuns().catch(() => undefined);
      return true;
    } catch (error) {
      setRecordingError(messageOf(error));
      return false;
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  }, [busy, initialized, refreshSavedRuns, showPauses]);

  const stop = useCallback(async () => {
    const pressedAt = Date.now();
    const log = (step: string) => console.log(`[NUDEL stop] +${Date.now() - pressedAt}ms ${step}`);
    const id = runId.current;
    log(`requested, run ${id ?? 'none'}`);
    if (!recordingRef.current || !id || operationInProgress.current) {
      log(`ignored: recording=${recordingRef.current} operationInProgress=${operationInProgress.current}`);
      return false;
    }
    operationInProgress.current = true;
    setBusy(true);
    setRecordingError(null);
    try {
      // Stop new GPS writes first, but never let GPS keep the run from being saved.
      let gpsError: unknown = null;
      try {
        await within(stopBackgroundRunTracking(), STOP_GPS_LIMIT_MS, 'Background GPS did not respond.');
        log('background GPS stopped');
      } catch (error) {
        gpsError = error;
        log(`background GPS not stopped: ${messageOf(error)}`);
      }

      log('saving the run');
      const completed = await within(
        completeStoredRun(id, pressedAt), SAVE_LIMIT_MS, 'Saving the finished run took too long. Press Stop again.',
      );
      log(`save finished, changed=${completed}`);
      if (!completed) {
        // An earlier attempt that timed out may have finished afterwards.
        const saved = await within(getStoredRun(id), REFRESH_LIMIT_MS, 'Saving the finished run took too long. Press Stop again.');
        if (!saved || saved.status === 'active') throw new Error('The active run could not be marked complete. Retry Stop Run.');
        log(`already saved as ${saved.status}`);
      }

      recordingRef.current = false;
      setRecording(false);
      setElapsedSeconds(startedAt.current === null
        ? 0
        : runningSeconds(startedAt.current, pausesRef.current, pressedAt));
      // Where background GPS never started there is nothing left running to report.
      if (gpsError && backgroundStarted.current) {
        setRecordingError(`Run saved, but background GPS could not be stopped: ${messageOf(gpsError)}`);
      }
      backgroundStarted.current = false;

      // The run is already saved; counting its territory may fail on its own.
      try {
        const captured = await within(captureStoredRunTerritory(id), SAVE_LIMIT_MS, 'The database did not respond.');
        if (runId.current === id) setTerritory(captured);
        log(`territory counted: ${captured?.fresh.length ?? 0} new of ${captured?.cells.length ?? 0}`);
      } catch (error) {
        log(`territory not counted: ${messageOf(error)}`);
        setRecordingError(current => current ?? `Run saved, but its territory could not be counted: ${messageOf(error)}`);
      }

      // Unlocks, missions and events; the screens then read the new totals.
      await within(settleRuns(), SAVE_LIMIT_MS, 'The database did not respond.').catch(() => undefined);
      runsChanged();

      // Not awaited: the cloud is optional and retries on its own when offline.
      requestCloudSync();

      try {
        await within(Promise.all([refreshCurrentRun(), refreshSavedRuns()]), REFRESH_LIMIT_MS, 'The database did not respond.');
        log('summary refreshed');
      } catch (error) {
        log(`summary not refreshed: ${messageOf(error)}`);
        setRecordingError(`Could not refresh the saved route: ${messageOf(error)}`);
      }
      return true;
    } catch (error) {
      log(`failed: ${messageOf(error)}`);
      setRecordingError(messageOf(error));
      return false;
    } finally {
      operationInProgress.current = false;
      setBusy(false);
      log('button released');
    }
  }, [refreshCurrentRun, refreshSavedRuns]);

  /** The clock stops or starts at the tap; if that cannot be saved, it goes back. */
  const setPaused = useCallback(async (pause: boolean) => {
    const id = runId.current, before = pausesRef.current, at = Date.now();
    const open = before.some(item => item.resumed_at === null);
    if (!recordingRef.current || !id || open === pause) return;
    showPauses(pause ? [...before, { paused_at: at, resumed_at: null }] : before.map(item => item.resumed_at === null ? { ...item, resumed_at: at } : item));
    pausing.current = true;
    try {
      await (pause ? pauseStoredRun(id, at) : resumeStoredRun(id, at));
    } catch (error) {
      showPauses(before);
      setRecordingError(`Could not pause or resume: ${messageOf(error)}`);
    } finally {
      pausing.current = false;
    }
  }, [showPauses]);

  const openSavedRun = useCallback(async (id: string) => {
    if (recordingRef.current || operationInProgress.current || busy) return false;
    operationInProgress.current = true;
    setBusy(true);
    try {
      const saved = await getStoredRun(id);
      if (!saved || saved.status === 'active') return false;
      showRun(saved);
      // Runs from before territory existed were never counted: show none.
      setTerritory(await getStoredRunTerritory(id).catch(() => null));
      return true;
    } catch (error) {
      setRecordingError(`Could not open the saved run: ${messageOf(error)}`);
      return false;
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  }, [busy, showRun]);

  /** Deletes the finished run on display, here and (when it was sent) in the cloud. */
  const deleteRun = useCallback(async () => {
    const id = runId.current;
    if (recordingRef.current || operationInProgress.current || !id) return false;
    operationInProgress.current = true;
    setBusy(true);
    try {
      if (!await deleteStoredRun(id)) return false;
      deleteCloudRun(id);
      await settleRuns();
      runsChanged();
      void refreshSavedRuns().catch(() => undefined);
      return true;
    } catch (error) {
      console.log(`[NUDEL delete] ${messageOf(error)}`);
      return false;
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  }, [refreshSavedRuns]);

  const retryTracking = useCallback(async () => {
    retryForeground();
    if (!recordingRef.current) return;
    if (retryInProgress.current) return;
    retryInProgress.current = true;
    setRecordingError(null);
    try {
      const foreground = await Location.getForegroundPermissionsAsync();
      if (!foreground.granted) {
        const request = foreground.canAskAgain
          ? await Location.requestForegroundPermissionsAsync()
          : foreground;
        if (!request.granted) throw new Error('Foreground location permission is not enabled.');
      }
      if (!await Location.hasServicesEnabledAsync()) throw new Error('Turn on device location services.');
      try {
        await requireBackgroundPermission();
        await startBackgroundRunTracking();
        // Stop may have been pressed meanwhile.
        if (recordingRef.current) backgroundStarted.current = true;
        else await stopBackgroundRunTracking();
      } catch (error) {
        if (recordingRef.current) setRecordingError(backgroundWarning(error));
      }
    } catch (error) {
      if (recordingRef.current) setRecordingError(messageOf(error));
    } finally {
      retryInProgress.current = false;
    }
  }, [retryForeground]);

  const distanceKm = distanceMeters / 1000;
  const splits = useMemo(() => runStartedAt === null ? [] : runSplits(route, pauses, runStartedAt), [route, pauses, runStartedAt]);
  return {
    recording,
    hasSession,
    route,
    distanceMeters,
    distanceKm,
    elapsedSeconds,
    startedAt: runStartedAt,
    runId: shownRunId,
    splits,
    paused: recording && pauses.some(pause => pause.resumed_at === null),
    setPaused,
    paceSecondsPerKm: distanceKm > 0 ? elapsedSeconds / distanceKm : null,
    savedRuns,
    territory,
    initialized,
    busy,
    ...location,
    error: recordingError ?? location.error,
    start,
    stop,
    openSavedRun,
    deleteRun,
    retryTracking,
  };
}
