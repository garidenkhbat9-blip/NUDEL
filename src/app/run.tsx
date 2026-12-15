import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Action, Badge, Body, Label, Page, PageTop, Reveal, SectionRow } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { ActiveRunPreview, RunSummaryPreview } from '@/components/run/run-instrument';
import { mongolian } from '@/components/run/run-text';
import { runCopy, runStatusCopy, translateRunError } from '@/constants/run-copy';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useRunRecording } from '@/hooks/use-run-recording';
import { useScreenActive } from '@/hooks/use-screen-active';
import { formatDuration, formatRunStartShort } from '@/location/run-time';
import { palette } from '@/theme/tokens';

const { ready: copy, metrics } = runCopy;

export default function RunScreen() {
  const run = useRunRecording();
  const { recording, initialized, busy, start } = run;
  const startRequested = useLocalSearchParams<{ start?: string }>().start === '1';
  const screenActive = useScreenActive();
  const requestHandled = useRef(false);
  const [showSummary, setShowSummary] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  const reduced = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // The map's Start button asks for exactly one start. setParams changes the
  // focused route, so wait until this screen is the one on display.
  useEffect(() => {
    if (!startRequested) { requestHandled.current = false; return; }
    if (requestHandled.current || !screenActive || !initialized || (busy && !recording)) return;
    requestHandled.current = true;
    if (!recording) void start().then(started => setStartFailed(!started));
    router.setParams({ start: undefined });
  }, [startRequested, screenActive, initialized, busy, recording, start]);

  // A summary belongs to the visit that opened it; coming back shows Start.
  useFocusEffect(useCallback(() => () => setShowSummary(false), []));

  const visiblePhase = recording ? 'active' : showSummary && run.startedAt !== null ? 'summary' : 'ready';
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: !reduced });
  }, [visiblePhase, reduced]);

  async function startRun() {
    setStartFailed(!await start());
  }
  function stopRun() {
    // Recording keeps the active screen up until the run is really saved.
    setStartFailed(false);
    setShowSummary(true);
    void run.stop();
  }
  function showSavedRun(id: string) {
    setStartFailed(false);
    void run.openSavedRun(id).then(opened => { if (opened) setShowSummary(true); });
  }

  const waiting = startRequested || !initialized || busy;
  const finishedRuns = run.savedRuns.filter(item => item.status !== 'active');

  return <Page dark scrollRef={scroll}>
    {visiblePhase !== 'active' && <PageTop chapter={runCopy.chapter} title={runCopy.title} dark right={<Badge dark>{runCopy.localBadge}</Badge>} />}
    <Reveal key={visiblePhase}>
      {visiblePhase === 'ready' ? <>
        <Pressable
          disabled={waiting}
          onPress={() => void startRun()}
          accessibilityRole="button"
          accessibilityLabel={runCopy.map.startLabel}
          accessibilityHint={copy.startHint}
          accessibilityState={{ disabled: waiting, busy: waiting }}
          style={({ pressed }) => [styles.start, waiting && { opacity: 0.55 }, pressed && !reduced && { transform: [{ scale: 0.97 }] }]}
        >
          <Icon name="play" size={56} />
          <Text style={styles.startText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{copy.start}</Text>
        </Pressable>
        <View accessibilityLiveRegion="polite" style={styles.message}>
          {waiting
            ? <Body dark style={styles.note}>{copy.waiting}</Body>
            : run.error
              ? <Text style={styles.error}>{translateRunError(run.error)}</Text>
              : <Body dark style={styles.note}>{copy.note}</Body>}
          {!waiting && startFailed && <Action tone="light" icon="refresh" onPress={() => void startRun()}>
            <Text style={mongolian.bold}>{copy.retry}</Text>
          </Action>}
        </View>
        {!!finishedRuns.length && <View style={{ marginTop: 24 }}>
          <Label dark style={styles.section}>{copy.recentRuns}</Label>
          {finishedRuns.map(item => (
            <SectionRow
              key={item.id}
              dark
              icon="clock"
              title={formatRunStartShort(item.started_at)}
              detail={`${(item.distance / 1000).toFixed(2)} ${metrics.distanceUnit} · ${formatDuration(item.duration)} · ${runStatusCopy[item.status]}`}
              onPress={() => showSavedRun(item.id)}
            />
          ))}
        </View>}
      </> : visiblePhase === 'active' ? <ActiveRunPreview
        startedAt={run.startedAt}
        distanceKm={run.distanceKm}
        elapsedSeconds={run.elapsedSeconds}
        paceSecondsPerKm={run.paceSecondsPerKm}
        route={run.route}
        locationPayload={run.bridgePayload}
        status={run.status}
        error={run.error}
        canAskAgain={run.canAskAgain}
        busy={busy}
        onStop={stopRun}
        onRetry={run.retryTracking}
      /> : <RunSummaryPreview
        onBack={() => setShowSummary(false)}
        startedAt={run.startedAt ?? 0}
        distanceKm={run.distanceKm}
        elapsedSeconds={run.elapsedSeconds}
        paceSecondsPerKm={run.paceSecondsPerKm}
        route={run.route}
        locationPayload={run.bridgePayload}
        territory={run.territory}
        error={run.error}
      />}
    </Reveal>
  </Page>;
}

const styles = StyleSheet.create({
  start: { width: 176, height: 176, borderRadius: 88, marginTop: 24, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: palette.mint },
  startText: { ...mongolian.bold, fontSize: 24, lineHeight: 30, color: palette.ink },
  message: { marginTop: 24, gap: 16 },
  note: { ...mongolian.regular, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  error: { ...mongolian.medium, fontSize: 15, lineHeight: 22, color: palette.coral, textAlign: 'center' },
  section: { ...mongolian.medium, fontSize: 13, lineHeight: 18 },
});
