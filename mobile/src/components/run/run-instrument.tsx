import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Heading } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import WorldMap from '@/components/world/world-map';
import { gpsLabel, runCopy, translateRunError } from '@/constants/run-copy';
import type { MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { formatDuration, formatRunStart, runTitle } from '@/location/run-time';
import { palette, radii, type } from '@/theme/tokens';
import type { RunTerritory } from '@/territory/territory-storage-core';
import { CelebratingRunner } from './celebrating-runner';
import { mongolian } from './run-text';

const { active: activeCopy, metrics, summary } = runCopy;

function formatPace(secondsPerKm: number | null) {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm)) return '—′—″';
  const pace = Math.max(0, Math.floor(secondsPerKm));
  return `${Math.floor(pace / 60)}′${String(pace % 60).padStart(2, '0')}″`;
}

function Metric({ value, label, unit, boxed = false }: { value: string; label: string; unit?: string; boxed?: boolean }) {
  return <View accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`} style={[styles.metric, boxed && styles.metricBox]}>
    <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
    <Text style={styles.metricLabel}>{unit ? `${label}, ${unit}` : label}</Text>
  </View>;
}

/** A plain tap, then the system dialog: a stray pocket tap cannot end the run. */
function StopButton({ onStop, busy }: { onStop: () => void; busy: boolean }) {
  function confirm() {
    Alert.alert(activeCopy.stopQuestion, undefined, [
      { text: activeCopy.keepRunning, style: 'cancel' },
      { text: activeCopy.stop, style: 'destructive', onPress: onStop },
    ]);
  }
  return <View style={styles.roundAction}>
    <Pressable
      disabled={busy}
      onPress={confirm}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={activeCopy.stop}
      accessibilityState={{ disabled: busy, busy }}
      style={({ pressed }) => [styles.stop, { opacity: busy ? 0.55 : pressed ? 0.75 : 1 }]}
    >
      <Icon name="stop" size={30} />
    </Pressable>
    <Text style={styles.roundLabel}>{busy ? activeCopy.stopping : activeCopy.stop}</Text>
  </View>;
}

export function ActiveRunPreview({
  startedAt,
  distanceKm,
  elapsedSeconds,
  paceSecondsPerKm,
  route,
  locationPayload,
  status,
  error,
  canAskAgain,
  busy,
  onStop,
  onRetry,
}: {
  startedAt: number | null;
  distanceKm: number;
  elapsedSeconds: number;
  paceSecondsPerKm: number | null;
  route: readonly RecordedRoutePoint[];
  locationPayload: MapLocationPayload;
  status: string;
  error: string | null;
  canAskAgain: boolean | null;
  busy: boolean;
  onStop: () => void;
  onRetry: () => void;
}) {
  const duration = formatDuration(elapsedSeconds);
  return <View style={{ gap: 18 }}>
    <View style={styles.status}>
      <View style={styles.statusDot} />
      <Text style={styles.statusText}>{activeCopy.recording}</Text>
      <View style={styles.gps}>
        <Icon name="signal" size={17} color={status === 'ready' ? palette.mint : palette.nightMuted} />
        <Text style={styles.gpsText}>{gpsLabel(status)}</Text>
      </View>
    </View>
    <View style={styles.mapFrame}><WorldMap locationPayload={locationPayload} route={route} /></View>
    <View accessible accessibilityLabel={`${metrics.duration}: ${duration}`} style={{ alignItems: 'center' }}>
      <Text style={[styles.time, elapsedSeconds >= 3600 && styles.timeWithHours]} numberOfLines={1}>{duration}</Text>
      <Text style={styles.metricLabel}>{metrics.duration}</Text>
    </View>
    <View style={styles.row}>
      <Metric value={distanceKm.toFixed(2)} label={metrics.distance} unit={metrics.distanceUnit} />
      <View style={styles.rule} />
      <Metric value={formatPace(paceSecondsPerKm)} label={metrics.pace} unit={metrics.paceUnit} />
    </View>
    {!!error && <Body dark style={styles.error}>{translateRunError(error)}</Body>}
    {error
      ? <Action disabled={busy} compact tone="light" icon="refresh" onPress={onRetry}>
        <Text style={mongolian.bold}>{status === 'permission-denied' && canAskAgain ? activeCopy.retryPermission : activeCopy.retry}</Text>
      </Action>
      : null}
    <StopButton busy={busy} onStop={onStop} />
    {startedAt !== null && <Text style={styles.started}>{activeCopy.startedAt(formatRunStart(startedAt))}</Text>}
  </View>;
}

export function RunSummaryPreview({
  onBack,
  startedAt,
  distanceKm,
  elapsedSeconds,
  paceSecondsPerKm,
  route,
  locationPayload,
  territory,
  error,
}: {
  onBack: () => void;
  startedAt: number;
  distanceKm: number;
  elapsedSeconds: number;
  paceSecondsPerKm: number | null;
  route: readonly RecordedRoutePoint[];
  locationPayload: MapLocationPayload;
  /** Null until the run's territory has been counted, and for runs that never were. */
  territory: RunTerritory | null;
  error: string | null;
}) {
  const territoryText = territory ? summary.territory(territory.fresh.length, territory.total) : '';
  const celebrate = !!territory && territory.fresh.length > 0;
  return <View style={{ gap: 18 }}>
    <View style={{ gap: 4 }}>
      <Body dark style={mongolian.regular}>{formatRunStart(startedAt)}</Body>
      <Heading dark style={styles.title}>{runTitle(startedAt)}</Heading>
    </View>
    {route.length
      ? <View style={styles.mapFrame}><WorldMap locationPayload={locationPayload} route={route} territory={territory ?? undefined} /></View>
      : <Body dark style={mongolian.regular}>{summary.noRoute}</Body>}
    {!!territoryText && <Text accessibilityLiveRegion="polite" style={styles.territory}>{territoryText}</Text>}
    {celebrate && <CelebratingRunner label={territoryText} />}
    <View style={styles.grid}>
      <Metric boxed value={distanceKm.toFixed(2)} label={metrics.distance} unit={metrics.distanceUnit} />
      <Metric boxed value={formatDuration(elapsedSeconds)} label={metrics.duration} />
      <Metric boxed value={formatPace(paceSecondsPerKm)} label={metrics.pace} unit={metrics.paceUnit} />
      <Metric boxed value={String(route.length)} label={metrics.points} />
    </View>
    {!!error && <Body dark style={styles.error}>{translateRunError(error)}</Body>}
    <Action tone="mint" icon={false} onPress={onBack}><Text style={mongolian.bold}>{summary.back}</Text></Action>
  </View>;
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.mint },
  statusText: { ...mongolian.bold, fontSize: 15, color: palette.pearl },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' },
  gpsText: { ...mongolian.medium, fontSize: 13, color: palette.nightMuted },
  mapFrame: { height: 210, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: palette.nightLine },
  time: { fontFamily: type.medium, fontSize: 64, lineHeight: 74, letterSpacing: -1, color: palette.pearl, fontVariant: ['tabular-nums'] },
  timeWithHours: { fontSize: 56 },
  row: { flexDirection: 'row', gap: 12 },
  metric: { flex: 1, alignItems: 'center', gap: 2 },
  metricValue: { fontFamily: type.medium, fontSize: 28, lineHeight: 36, color: palette.pearl, fontVariant: ['tabular-nums'] },
  metricLabel: { ...mongolian.regular, fontSize: 12, lineHeight: 17, color: palette.nightMuted, textAlign: 'center' },
  metricBox: { flexGrow: 1, flexShrink: 1, flexBasis: '44%', alignItems: 'flex-start', padding: 16, borderRadius: 18, borderWidth: 1, borderColor: palette.nightLine },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rule: { width: 1, backgroundColor: palette.nightLine },
  roundAction: { alignItems: 'center', gap: 4 },
  stop: { width: 72, height: 72, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral },
  roundLabel: { ...mongolian.bold, fontSize: 15, color: palette.pearl, marginTop: 4 },
  error: { ...mongolian.regular, fontSize: 13, lineHeight: 19 },
  started: { ...mongolian.regular, fontSize: 12, color: palette.nightMuted, textAlign: 'center' },
  title: { ...mongolian.bold, fontSize: 32, lineHeight: 39 },
  territory: { ...mongolian.bold, fontSize: 18, lineHeight: 24, color: palette.mint },
});
