import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Reveal } from '@/components/ui/primitives';
import { setTabBarHidden } from '@/components/navigation/tab-bar-visibility';
import { ActiveRunPreview, RunSummaryPreview } from '@/components/run/run-instrument';
import { RunReady } from '@/components/run/run-ready';
import { useForegroundLocation } from '@/hooks/use-foreground-location';
import { useRunRecording } from '@/hooks/use-run-recording';
import { useScreenActive } from '@/hooks/use-screen-active';
import { useHomeStats } from '@/stats/use-home-stats';
import { stride } from '@/theme/tokens';

export default function RunScreen() {
  const run = useRunRecording();
  const { recording, initialized, busy, start } = run;
  const params = useLocalSearchParams<{ start?: string; runId?: string }>();
  const startRequested = params.start === '1';
  const screenActive = useScreenActive();
  const requestHandled = useRef(false);
  const [showSummary, setShowSummary] = useState(false);
  /** True for the run that just ended, false for one opened from the history. */
  const [justFinished, setJustFinished] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  const [focused, setFocused] = useState(false);

  // An older link may still ask for exactly one start. setParams changes the
  // focused route, so wait until this screen is the one on display.
  useEffect(() => {
    if (!startRequested) { requestHandled.current = false; return; }
    if (requestHandled.current || !screenActive || !initialized || (busy && !recording)) return;
    requestHandled.current = true;
    if (!recording) void start().then(started => setStartFailed(!started));
    router.setParams({ start: undefined });
  }, [startRequested, screenActive, initialized, busy, recording, start]);

  // Home's last-run row opens that run's summary here.
  const { openSavedRun } = run;
  useEffect(() => {
    if (!params.runId || !screenActive || !initialized || recording) return;
    const id = params.runId;
    router.setParams({ runId: undefined });
    void openSavedRun(id).then(opened => {
      if (!opened) return;
      setStartFailed(false);
      setJustFinished(false);
      setShowSummary(true);
    });
  }, [params.runId, screenActive, initialized, recording, openSavedRun]);

  // A summary belongs to the visit that opened it; coming back shows Start.
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setShowSummary(false); };
  }, []));

  // The bottom bar steps aside while a run is being recorded.
  useEffect(() => {
    setTabBarHidden(focused && recording);
  }, [focused, recording]);
  useEffect(() => () => setTabBarHidden(false), []);

  const visiblePhase = recording ? 'active' : showSummary && run.startedAt !== null ? 'summary' : 'ready';

  const gps = useForegroundLocation({ enabled: visiblePhase === 'ready' });
  const { stats } = useHomeStats();

  async function startRun() {
    setStartFailed(!await start());
  }
  function stopRun() {
    // Recording keeps the active screen up until the run is really saved.
    setStartFailed(false);
    setJustFinished(true);
    setShowSummary(true);
    void run.stop();
  }

  async function deleteRun() {
    const deleted = await run.deleteRun();
    if (deleted) { setShowSummary(false); router.navigate('/'); }
    return deleted;
  }

  const waiting = startRequested || !initialized || busy;

  if (visiblePhase === 'ready') {
    return <RunReady
      mapActive={screenActive}
      gpsReady={gps.status === 'ready'}
      territoryTotal={stats.territoryTotal}
      waiting={waiting}
      error={run.error}
      startFailed={startFailed}
      onStart={() => void startRun()}
    />;
  }

  // Each phase lays out its own full screen: no page header or badge here.
  return <View style={{ flex: 1, backgroundColor: stride.canvas }}>
    <Reveal key={visiblePhase} style={{ flex: 1 }}>
      {visiblePhase === 'active' ? <ActiveRunPreview
        distanceKm={run.distanceKm}
        elapsedSeconds={run.elapsedSeconds}
        paceSecondsPerKm={run.paceSecondsPerKm}
        route={run.route}
        splits={run.splits}
        locationPayload={run.bridgePayload}
        status={run.status}
        error={run.error}
        canAskAgain={run.canAskAgain}
        busy={busy}
        paused={run.paused}
        onPause={pause => void run.setPaused(pause)}
        onStop={stopRun}
        onRetry={run.retryTracking}
      /> : <RunSummaryPreview
        justFinished={justFinished}
        onBack={() => setShowSummary(false)}
        startedAt={run.startedAt ?? 0}
        distanceKm={run.distanceKm}
        elapsedSeconds={run.elapsedSeconds}
        paceSecondsPerKm={run.paceSecondsPerKm}
        route={run.route}
        locationPayload={run.bridgePayload}
        territory={run.territory}
        splits={run.splits}
        onDelete={deleteRun}
        error={run.error}
      />}
    </Reveal>
  </View>;
}
