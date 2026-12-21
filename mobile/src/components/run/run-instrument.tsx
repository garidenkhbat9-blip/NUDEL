import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Icon } from '@/components/ui/icon';
import WorldMap from '@/components/world/world-map';
import { gpsLabel, runCopy, translateRunError } from '@/constants/run-copy';
import type { MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { formatDuration } from '@/location/run-time';
import { formatPace, formatRunStartUB, runTitleUB } from '@/stats/home-stats';
import { alpha, palette, type } from '@/theme/tokens';
import type { RunTerritory } from '@/territory/territory-storage-core';
import { CelebratingRunner } from './celebrating-runner';
import { mongolian } from './run-text';

const { active: activeCopy } = runCopy;
const number = { fontFamily: type.number, fontVariant: ['tabular-nums'] as const, color: palette.pearl };

function gpsText(status: string, accuracy: number | null | undefined) {
  if (status === 'ready') {
    return accuracy != null && Number.isFinite(accuracy) ? `${activeCopy.gpsGood} · ±${Math.round(accuracy)} м` : activeCopy.gpsGood;
  }
  if (status === 'poor-accuracy') return 'GPS сул';
  return gpsLabel(status);
}

/** A plain tap, then the system dialog: a stray pocket tap cannot end the run. */
function StopButton({ onStop, busy }: { onStop: () => void; busy: boolean }) {
  function confirm() {
    Alert.alert(activeCopy.stopQuestion, undefined, [
      { text: activeCopy.keepRunning, style: 'cancel' },
      { text: activeCopy.stop, style: 'destructive', onPress: onStop },
    ]);
  }
  return <Pressable
    disabled={busy}
    onPress={confirm}
    hitSlop={12}
    accessibilityRole="button"
    accessibilityLabel={activeCopy.stop}
    accessibilityState={{ disabled: busy, busy }}
    style={({ pressed }) => [styles.stop, { opacity: busy ? 0.55 : pressed ? 0.75 : 1 }]}
  >
    <View style={styles.stopSquare} />
    <Text style={styles.stopText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
      {busy ? activeCopy.stopping : activeCopy.stop}
    </Text>
  </Pressable>;
}

function ErrorNote({ error, onRetry, retryLabel, busy }: { error: string; onRetry?: () => void; retryLabel?: string; busy?: boolean }) {
  return <View style={styles.errorBox} accessibilityLiveRegion="polite">
    <Text style={styles.errorText}>{translateRunError(error)}</Text>
    {onRetry && <Pressable disabled={busy} onPress={onRetry} accessibilityRole="button"
      style={({ pressed }) => [styles.retry, (pressed || busy) && { opacity: 0.6 }]}>
      <Icon name="refresh" size={16} color={palette.mint} />
      <Text style={styles.retryText}>{retryLabel}</Text>
    </Pressable>}
  </View>;
}

export function ActiveRunPreview({
  distanceKm,
  elapsedSeconds,
  paceSecondsPerKm,
  route,
  locationPayload,
  status,
  error,
  canAskAgain,
  busy,
  freshTerritory,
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
  /** New cells this run has captured so far. Territory is only counted once a run is saved, so this is not passed yet. */
  freshTerritory?: number;
  onStop: () => void;
  onRetry: () => void;
}) {
  const insets = useSafeAreaInsets();
  const duration = formatDuration(elapsedSeconds);
  const pace = formatPace(paceSecondsPerKm);
  return <View style={[styles.activeScreen, {
    paddingTop: insets.top + 20, paddingBottom: insets.bottom + 36,
    paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
  }]}>
    <View style={styles.activeTop}>
      <View style={styles.recording}>
        <View style={styles.recordingGlow}><View style={styles.recordingDot} /></View>
        <Text style={styles.recordingText} maxFontSizeMultiplier={1.3}>{activeCopy.recording}</Text>
      </View>
      <Text style={styles.gpsText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{gpsText(status, locationPayload.location?.accuracy)}</Text>
    </View>

    <View style={styles.activeMap}>
      <WorldMap locationPayload={locationPayload} route={route} recording />
      {!!freshTerritory && <View pointerEvents="none" style={styles.freshPill}>
        <Text style={styles.freshPillText}>+{freshTerritory} шинэ нутаг</Text>
      </View>}
    </View>

    <View style={styles.activeMiddle}>
      <View accessible accessibilityLabel={`${runCopy.metrics.duration}: ${duration}`} style={{ alignItems: 'center' }}>
        <Text style={styles.time} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1}>{duration}</Text>
        <Text style={styles.caption}>{runCopy.metrics.duration}</Text>
      </View>
      <View style={styles.liveRow}>
        <View style={styles.liveCell} accessible accessibilityLabel={`${distanceKm.toFixed(2)} км`}>
          <Text style={styles.liveValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{distanceKm.toFixed(2)}</Text>
          <Text style={styles.caption}>км</Text>
        </View>
        <View style={styles.liveRule} />
        <View style={styles.liveCell} accessible accessibilityLabel={`Дундаж хурд ${pace} нэг км-т`}>
          <Text style={styles.liveValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{pace}</Text>
          <Text style={styles.caption}>дундаж хурд /км</Text>
        </View>
      </View>
      {!!error && <ErrorNote error={error} busy={busy} onRetry={onRetry}
        retryLabel={status === 'permission-denied' && canAskAgain ? activeCopy.retryPermission : activeCopy.retry} />}
    </View>

    <View style={{ alignItems: 'center' }}><StopButton busy={busy} onStop={onStop} /></View>
  </View>;
}

function SummaryStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
    <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    <View style={styles.inline}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{value}</Text>
      {!!unit && <Text style={styles.statUnit}>{unit}</Text>}
    </View>
  </View>;
}

function UploadIcon({ color }: { color: string }) {
  return <Svg width={20} height={20} viewBox="0 0 24 24">
    <Path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>;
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
  const insets = useSafeAreaInsets();
  const fresh = territory?.fresh.length ?? 0;
  const km = distanceKm.toFixed(2);
  const territoryLine = territory ? `+${fresh} шинэ нутаг, нийт ${territory.total}` : '';

  function share() {
    void Share.share({ message: `NUDEL-д ${km} км гүйж ${fresh} шинэ нутаг эзэллээ` }).catch(() => undefined);
  }

  return <ScrollView
    style={styles.summaryScreen}
    contentContainerStyle={[styles.summaryContent, {
      paddingTop: insets.top + 20, paddingBottom: insets.bottom + 34,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }]}
    showsVerticalScrollIndicator={false}
  >
    <View style={styles.summaryHead}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Хаах" hitSlop={4}
        style={({ pressed }) => [styles.close, pressed && { opacity: 0.7 }]}>
        <Icon name="close" size={20} color={palette.pearl} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.summaryTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>{runTitleUB(startedAt)}</Text>
        <Text style={styles.summaryDate} numberOfLines={1} maxFontSizeMultiplier={1.3}>{formatRunStartUB(startedAt)}</Text>
      </View>
    </View>

    <View style={styles.territoryCard} accessibilityLiveRegion="polite">
      {fresh > 0 && <CelebratingRunner label={territoryLine} style={styles.runner} />}
      <View style={styles.territoryText}>
        {territory === null
          ? <Text style={styles.territoryNote}>Энэ гүйлтийн нутаг тоологдоогүй байна.</Text>
          : fresh > 0
            ? <>
              <View style={styles.inline}>
                <Text style={styles.freshNumber} maxFontSizeMultiplier={1.1}>+{fresh}</Text>
                <Text style={styles.freshLabel}>шинэ нутаг</Text>
              </View>
              <Text style={styles.territoryNote}>Нийт <Text style={styles.noteNumber}>{territory.total}</Text> нутаг болсон</Text>
            </>
            : <Text style={styles.territoryNote}>Энэ удаа шинэ нутаг нэмэгдсэнгүй — шинэ гудамжаар гүйгээд үзээрэй</Text>}
      </View>
    </View>

    {route.length
      ? <View style={styles.summaryMap}><WorldMap locationPayload={locationPayload} route={route} territory={territory ?? undefined} /></View>
      : <Text style={styles.territoryNote}>{runCopy.summary.noRoute}</Text>}

    <View style={styles.grid}>
      <SummaryStat label="Зай" value={km} unit="км" />
      <SummaryStat label="Хугацаа" value={formatDuration(elapsedSeconds)} />
      <SummaryStat label="Дундаж хурд" value={formatPace(paceSecondsPerKm)} unit="/км" />
      <SummaryStat label="Нийт нутаг" value={territory ? String(territory.total) : '—'} />
    </View>

    {!!error && <ErrorNote error={error} />}

    <View style={styles.actions}>
      <Pressable onPress={share} accessibilityRole="button" style={({ pressed }) => [styles.shareButton, pressed && { opacity: 0.7 }]}>
        <UploadIcon color={palette.pearl} />
        <Text style={styles.shareText}>Хуваалцах</Text>
      </Pressable>
      <Pressable onPress={() => router.navigate('/')} accessibilityRole="button" style={({ pressed }) => [styles.doneButton, pressed && { opacity: 0.8 }]}>
        <Text style={styles.doneText}>Болсон</Text>
      </Pressable>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  caption: { ...mongolian.regular, fontSize: 13, lineHeight: 18, color: palette.nightMuted, textAlign: 'center' },

  activeScreen: { flex: 1, backgroundColor: palette.midnight },
  activeTop: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  recording: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recordingGlow: { padding: 4, borderRadius: 9, backgroundColor: alpha(palette.mint, 0.2) },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.mint },
  recordingText: { ...mongolian.semibold, fontSize: 14, lineHeight: 20, color: palette.pearl },
  gpsText: { ...mongolian.medium, flexShrink: 1, fontSize: 13, lineHeight: 18, color: palette.nightMuted },
  // Shrinks on short phones so the stop button always stays on screen.
  activeMap: { height: 320, minHeight: 160, flexShrink: 1, marginTop: 8, borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: palette.nightLine },
  freshPill: { position: 'absolute', left: 12, bottom: 12, height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: palette.gold },
  freshPillText: { ...mongolian.semibold, fontSize: 13, lineHeight: 18, color: palette.ink },
  activeMiddle: { flexGrow: 1, flexShrink: 0, justifyContent: 'center', gap: 22, paddingVertical: 16 },
  time: { ...number, fontSize: 80, lineHeight: 88, letterSpacing: -4 },
  liveRow: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: palette.nightLine, paddingVertical: 14 },
  liveCell: { flex: 1, alignItems: 'center', gap: 2 },
  liveRule: { width: 1, backgroundColor: palette.nightLine },
  liveValue: { ...number, fontSize: 32, lineHeight: 38, letterSpacing: -1 },
  stop: { width: 96, height: 96, borderRadius: 48, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  stopSquare: { width: 22, height: 22, borderRadius: 5, backgroundColor: palette.ink },
  stopText: { ...mongolian.bold, fontSize: 14, lineHeight: 18, color: palette.ink },
  errorBox: { borderRadius: 18, backgroundColor: palette.nightSurface, padding: 14, gap: 10 },
  errorText: { ...mongolian.regular, fontSize: 13, lineHeight: 19, color: palette.pearl },
  retry: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: palette.nightLine },
  retryText: { ...mongolian.semibold, fontSize: 14, color: palette.mint },

  summaryScreen: { flex: 1, backgroundColor: palette.midnight },
  summaryContent: { flexGrow: 1, gap: 14 },
  summaryHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.nightSurface, alignItems: 'center', justifyContent: 'center' },
  summaryTitle: { ...mongolian.bold, fontSize: 20, lineHeight: 26, color: palette.pearl },
  summaryDate: { ...mongolian.regular, fontSize: 12, lineHeight: 16, color: palette.nightMuted },
  territoryCard: { height: 128, borderRadius: 28, backgroundColor: palette.nightSurface, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  runner: { width: 112, height: 128, borderRadius: 0, borderWidth: 0 },
  territoryText: { flex: 1, paddingHorizontal: 20, gap: 2 },
  freshNumber: { fontFamily: type.number, fontSize: 48, lineHeight: 54, letterSpacing: -2, color: palette.gold },
  freshLabel: { ...mongolian.semibold, fontSize: 16, lineHeight: 22, color: palette.pearl },
  territoryNote: { ...mongolian.regular, fontSize: 13, lineHeight: 19, color: palette.nightMuted },
  noteNumber: { fontFamily: type.number, color: palette.pearl },
  summaryMap: { height: 216, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: palette.nightLine },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexBasis: '45%', flexGrow: 1, height: 72, borderRadius: 20, backgroundColor: palette.nightSurface, paddingHorizontal: 14, justifyContent: 'center', gap: 2 },
  statLabel: { ...mongolian.regular, fontSize: 12, lineHeight: 16, color: palette.nightMuted },
  statValue: { ...number, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, flexShrink: 1 },
  statUnit: { ...mongolian.medium, fontSize: 13, color: palette.nightMuted },
  actions: { flexDirection: 'row', gap: 10, marginTop: 'auto' },
  shareButton: { flex: 1, height: 56, borderRadius: 28, borderWidth: 1, borderColor: palette.nightLine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shareText: { ...mongolian.semibold, fontSize: 15, color: palette.pearl },
  doneButton: { flex: 1.4, height: 56, borderRadius: 28, backgroundColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  doneText: { ...mongolian.bold, fontSize: 16, color: palette.ink },
});
