import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { BRIDGE_VERSION, parseViewerEvent, type ViewerCommand } from '@/characters/contracts.mjs';
import { viewerHtml } from '@/characters/viewer-html';
import { Action } from '@/components/ui/primitives';
import { palette, type } from '@/theme/tokens';
import { ViewerSurface } from './viewer-surface';
import type { RunnerViewerProps } from './viewer-types';
import type { LoadedRunner } from '@/characters/repository.mjs';

type CommandBody = ViewerCommand extends infer T ? T extends ViewerCommand ? Omit<T, 'version' | 'session' | 'requestId'> : never : never;

export function RunnerViewer(props: RunnerViewerProps) {
  const [revision, setRevision] = useState(0);
  return <ViewerSession key={revision} {...props} retry={() => setRevision(value => value + 1)} />;
}

function ViewerSession({ runner, animation, active, reducedMotion, onApplied, onSwipe, onMetrics, retry }: RunnerViewerProps & { retry: () => void }) {
  const [session] = useState(() => randomUUID());
  const html = useMemo(() => viewerHtml(session, Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'null'), [session]);
  const sendRef = useRef<((raw: string) => void) | null>(null);
  const sequence = useRef(0), expected = useRef(-1);
  const failed = useRef(false);
  const applyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const callbacks = useRef({ onApplied, onSwipe, onMetrics, runner });
  const [ready, setReady] = useState(false), [verified, setVerified] = useState<LoadedRunner | null>(null), [error, setError] = useState('');
  // Only the first runner needs a cover; after that the old one stays on stage until the next is ready.
  const waiting = !ready || !verified;
  useEffect(() => { callbacks.current = { onApplied, onSwipe, onMetrics, runner }; }, [onApplied, onSwipe, onMetrics, runner]);
  const send = useCallback((body: CommandBody) => {
    const requestId = ++sequence.current;
    sendRef.current?.(JSON.stringify({ ...body, version: BRIDGE_VERSION, session, requestId }));
    return requestId;
  }, [session]);
  const failWithMessage = useCallback((message: string) => {
    failed.current = true; clearTimeout(applyTimer.current);
    setError(message); callbacks.current.onApplied(null);
  }, []);
  const failure = useCallback(() => failWithMessage('3D дүр тасарлаа.'), [failWithMessage]);
  const receive = useCallback((raw: string) => {
    const event = parseViewerEvent(raw, session);
    if (!event || failed.current) return;
    if (event.type === 'ready') setReady(true);
    else if (event.type === 'applied' && event.requestId === expected.current) {
      const current = callbacks.current.runner;
      if (event.characterId !== current?.selection.characterId || event.outfitId !== current.selection.outfitId) return;
      clearTimeout(applyTimer.current); setVerified(current); callbacks.current.onApplied(current);
    } else if (event.type === 'swipe') callbacks.current.onSwipe(event.direction);
    else if (event.type === 'error' && event.requestId >= expected.current) failWithMessage(event.message);
    else if (event.type === 'stats') callbacks.current.onMetrics?.(event);
  }, [session, failWithMessage]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(failure, 15000); return () => clearTimeout(timer);
  }, [ready, failure]);
  useEffect(() => {
    callbacks.current.onApplied(null);
    expected.current = -1;
    if (!ready || !runner) return;
    expected.current = send({ type: 'set', ...runner });
    const timer = setTimeout(() => failWithMessage('Дүр гарч ирэхэд хэт удлаа.'), 12000);
    applyTimer.current = timer;
    return () => clearTimeout(timer);
  }, [ready, runner, send, failWithMessage]);
  useEffect(() => { if (ready) send({ type: 'activity', active: active && !error, reducedMotion }); }, [ready, active, reducedMotion, error, send]);
  useEffect(() => { if (ready && runner) send({ type: 'motion', animationId: animation }); }, [ready, runner, animation, send]);
  useEffect(() => () => { send({ type: 'dispose' }); callbacks.current.onApplied(null); }, [send]);
  return <View style={styles.frame}>
    <ViewerSurface html={html} sendRef={sendRef} onMessage={receive} onFailure={failure} />
    {waiting && !error && <View pointerEvents="none" style={styles.status}><ActivityIndicator color={palette.mint} /><Text style={styles.copy}>Дүрийг ачаалж байна…</Text></View>}
    {!!error && <View style={styles.status}><Text style={styles.copy}>{error}</Text><Action compact tone="mint" onPress={retry} icon={false}>Дахин оролдох</Action></View>}
  </View>;
}
const styles = StyleSheet.create({
  frame: { flex: 1 }, status: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#101E2EEB' },
  copy: { color: palette.pearl, fontFamily: type.textMedium, textAlign: 'center', fontSize: 13 },
});
