import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Chip, Display, ListCard, Metric, ScreenHeader, Segment } from '@/components/ui/stride';
import { Icon } from '@/components/ui/icon';
import WorldMap from '@/components/world/world-map';
import { gpsLabel, runCopy, translateRunError } from '@/constants/run-copy';
import type { MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import type { Split } from '@/location/run-splits';
import { formatDuration } from '@/location/run-time';
import { MissionRow } from '@/components/progress/progress-cards';
import { useProgress } from '@/progress/store';
import { formatKm, formatPace, formatRunStartUB, runTitleUB } from '@/stats/home-stats';
import { compareRun, type RunComparison } from '@/stats/trend-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { stride, type } from '@/theme/tokens';
import type { RunTerritory } from '@/territory/territory-storage-core';
import { CelebratingRunner } from './celebrating-runner';
import { RunNumbers } from './run-numbers';

const { active: activeCopy } = runCopy;

function gpsText(status: string, accuracy: number | null | undefined) {
  if (status === 'ready') {
    return accuracy != null && Number.isFinite(accuracy) ? `${activeCopy.gpsGood} · ±${Math.round(accuracy)} м` : activeCopy.gpsGood;
  }
  if (status === 'poor-accuracy') return 'GPS сул';
  return gpsLabel(status);
}

/** A plain tap, then the system dialog: a stray pocket tap cannot end the run. */
function confirmStop(onStop: () => void) {
  Alert.alert(activeCopy.stopQuestion, undefined, [
    { text: activeCopy.keepRunning, style: 'cancel' },
    { text: activeCopy.stop, style: 'destructive', onPress: onStop },
  ]);
}

function ErrorNote({ error, onRetry, retryLabel, busy }: { error: string; onRetry?: () => void; retryLabel?: string; busy?: boolean }) {
  return <View style={styles.errorBox} accessibilityLiveRegion="polite">
    <Text style={styles.errorText}>{translateRunError(error)}</Text>
    {onRetry && <Button label={retryLabel ?? activeCopy.retry} icon="refresh" tone="outline" disabled={busy} onPress={onRetry} />}
  </View>;
}

/** Background GPS being off is known before the run and the run goes on, so it takes one line until tapped. */
function ActiveNote(props: Parameters<typeof ErrorNote>[0]) {
  const [open, setOpen] = useState(!props.error.startsWith('Background GPS is off'));
  if (open) return <ErrorNote {...props} />;
  return <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityHint="Дэлгэрэнгүйг харуулна" hitSlop={6} style={styles.noteLine}>
    <Icon name="help" size={18} color={stride.danger} />
    <Text style={[styles.errorText, { flex: 1 }]} numberOfLines={1}>{activeCopy.screenOn}</Text>
    <Icon name="chevron" size={16} color={stride.danger} />
  </Pressable>;
}

export function ActiveRunPreview({
  distanceKm,
  elapsedSeconds,
  paceSecondsPerKm,
  route,
  splits,
  locationPayload,
  status,
  error,
  canAskAgain,
  busy,
  paused,
  onPause,
  onStop,
  onRetry,
}: {
  distanceKm: number;
  elapsedSeconds: number;
  paceSecondsPerKm: number | null;
  route: readonly RecordedRoutePoint[];
  splits: readonly Split[];
  locationPayload: MapLocationPayload;
  status: string;
  error: string | null;
  canAskAgain: boolean | null;
  busy: boolean;
  paused: boolean;
  onPause: (pause: boolean) => void;
  onStop: () => void;
  onRetry: () => void;
}) {
  const insets = useSafeAreaInsets();
  const gpsGood = status === 'ready';
  const full = splits.filter(split => split.meters >= 1000), last = full[full.length - 1];
  // A short buzz for every new kilometre; opening a run that already has some stays quiet.
  const felt = useRef(full.length);
  useEffect(() => {
    if (full.length > felt.current) Vibration.vibrate(300);
    felt.current = full.length;
  }, [full.length]);

  return <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: stride.card }]}>
    <View style={styles.activeMap}>
      <WorldMap locationPayload={locationPayload} route={route} recording />
      {/* The map's own buttons are on its right side. */}
      <View pointerEvents="none" style={[styles.activeChips, { left: insets.left + 12 }]}>
        <Chip icon="gps" label={gpsText(status, locationPayload.location?.accuracy)} tone={gpsGood ? 'green' : 'plain'} />
        {paused && <Chip icon="pause" label={activeCopy.paused} tone="ink" />}
        {last && !paused && <Chip icon="pace" label={`${last.km}-р км: ${formatPace(last.seconds)}`} />}
      </View>
    </View>

    <Card level="mid" style={[styles.activeSheet, { marginLeft: insets.left + 12, marginRight: insets.right + 12, marginBottom: insets.bottom + 10 }]}>
      <RunNumbers seconds={elapsedSeconds} distanceKm={distanceKm} pace={paceSecondsPerKm} />
      {!!error && <ActiveNote key={error} error={error} busy={busy} onRetry={onRetry}
        retryLabel={status === 'permission-denied' && canAskAgain ? activeCopy.retryPermission : activeCopy.retry} />}
      <View style={styles.activeButtons}>
        <Button label={paused ? activeCopy.resume : activeCopy.pause} icon={paused ? 'play' : 'pause'} tone={paused ? 'blue' : 'outline'}
          disabled={busy} onPress={() => onPause(!paused)} style={styles.activeButton} />
        <Button label={busy ? activeCopy.stopping : activeCopy.stop} icon="stop" tone={paused ? 'outline' : 'blue'}
          disabled={busy} busy={busy} onPress={() => confirmStop(onStop)} style={styles.activeButton} />
      </View>
    </Card>
  </View>;
}

/** Each kilometre with its time; the longer the bar, the faster it was. */
function SplitsCard({ splits }: { splits: readonly Split[] }) {
  const pace = (split: Split) => split.seconds / (split.meters / 1000);
  const fastest = Math.min(...splits.map(pace));
  return <Card style={{ gap: 10 }}>
    <Display size={20}>КМ БҮРИЙН ХУРД</Display>
    {splits.map(split => {
      const label = split.meters >= 1000 ? `${split.km}` : (split.meters / 1000).toFixed(1);
      return <View key={split.km} style={styles.split} accessible accessibilityLabel={split.meters >= 1000 ? `${split.km}-р км: ${formatPace(pace(split))}` : `Сүүлийн ${label} км: ${formatPace(pace(split))}`}>
        <View style={{ width: 36 }}><Metric value={label} size={14} color={stride.muted} /></View>
        <View style={{ flex: 1 }}><View style={{ height: 22, borderRadius: 11, minWidth: 22, width: `${Math.max(8, fastest / pace(split) * 100)}%`, backgroundColor: pace(split) === fastest ? stride.blue : stride.halo }} /></View>
        <View style={{ width: 60, alignItems: 'flex-end' }}><Metric value={formatPace(pace(split))} size={15} /></View>
      </View>;
    })}
  </Card>;
}

function SummaryStat({ label, value, unit, note, good = false }: { label: string; value: string; unit?: string; note?: string; good?: boolean }) {
  return <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}${note ? `, ${note}` : ''}`}>
    <Metric value={value} unit={unit} size={24} />
    <Text style={styles.small} numberOfLines={1}>{label}</Text>
    {!!note && <Chip label={note} tone={good ? 'green' : 'plain'} style={{ marginTop: 4 }} />}
  </View>;
}

type Measure = 'meters' | 'pace' | 'fresh';
const measures: { id: Measure; label: string }[] = [
  { id: 'meters', label: 'Зай' }, { id: 'pace', label: 'Хурд' }, { id: 'fresh', label: 'Шинэ нутаг' },
];
/** Up to five saved runs ending with this one. A faster pace draws a taller bar. */
function RecentChart({ recent }: { recent: RunComparison['recent'] }) {
  const [measure, setMeasure] = useState<Measure>('meters');
  const score = (item: RunComparison['recent'][number]) => {
    const value = item[measure];
    return value === null ? null : measure === 'pace' ? 1 / value : value;
  };
  const top = Math.max(...recent.map(item => score(item) ?? 0)) || 1;
  const text = (item: RunComparison['recent'][number]) => measure === 'meters' ? formatKm(item.meters)
    : measure === 'pace' ? formatPace(item.pace) : item.fresh === null ? '—' : `+${item.fresh}`;
  return <Card style={{ gap: 14 }}>
    <Display size={20}>СҮҮЛИЙН {String(recent.length)} ГҮЙЛТ</Display>
    <Segment items={measures} value={measure} onChange={setMeasure} />
    <View style={styles.chart}>
      {recent.map(item => <View key={item.id} style={styles.chartColumn} accessible accessibilityLabel={`${item.label}: ${text(item)}`}>
        <View style={styles.chartTrack}>
          <View style={{ height: `${Math.max(4, (score(item) ?? 0) / top * 100)}%`, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: item.current ? stride.blue : stride.halo }} />
        </View>
        <Metric value={text(item)} size={13} center color={item.current ? stride.blueDeep : stride.ink} />
        <Text style={[styles.small, { textAlign: 'center' }, item.current && { color: stride.blueDeep, fontFamily: type.textBold }]} maxFontSizeMultiplier={1}>{item.label}</Text>
      </View>)}
    </View>
    {measure === 'meters' && <Text style={[styles.small, { textAlign: 'center' }]}>километр</Text>}
  </Card>;
}

export function RunSummaryPreview({
  justFinished,
  onBack,
  startedAt,
  distanceKm,
  elapsedSeconds,
  paceSecondsPerKm,
  route,
  locationPayload,
  territory,
  splits,
  error,
  onDelete,
}: {
  justFinished: boolean;
  onBack: () => void;
  startedAt: number;
  distanceKm: number;
  elapsedSeconds: number;
  paceSecondsPerKm: number | null;
  route: readonly RecordedRoutePoint[];
  locationPayload: MapLocationPayload;
  /** Null until the run's territory has been counted, and for runs that never were. */
  territory: RunTerritory | null;
  splits: readonly Split[];
  error: string | null;
  /** Resolves false when the run could not be deleted. */
  onDelete: () => Promise<boolean>;
}) {
  const insets = useSafeAreaInsets();
  const { stats } = useProfileStats();
  const against = compareRun(stats.runs, startedAt);
  const { content, progress } = useProgress();
  const missions = content.missions.filter(mission => progress.missions[mission.id] === startedAt);
  const [deleting, setDeleting] = useState(false), [notDeleted, setNotDeleted] = useState(false);
  const fresh = territory?.fresh.length ?? 0;
  const km = distanceKm.toFixed(2);
  const territoryLine = territory ? `+${fresh} шинэ нутаг, нийт ${territory.total}` : '';
  const pace = against.paceSeconds === null ? 0 : Math.round(against.paceSeconds);

  function share() {
    void Share.share({ message: `NUDEL-д ${km} км гүйж ${fresh} шинэ нутаг эзэллээ` }).catch(() => undefined);
  }

  function confirmDelete() {
    Alert.alert('Гүйлтийг устгах уу?', 'Зам, хугацаа, зөвхөн энэ гүйлтээр эзэлсэн нутаг устна. Буцаах боломжгүй. Нээгдсэн дүрүүд хэвээр үлдэнэ.', [
      { text: 'Болих', style: 'cancel' },
      { text: 'Устгах', style: 'destructive', onPress: () => {
        setDeleting(true); setNotDeleted(false);
        void onDelete().then(deleted => { setDeleting(false); setNotDeleted(!deleted); });
      } },
    ]);
  }

  return <ScrollView
    style={styles.screen}
    contentContainerStyle={{
      flexGrow: 1, gap: 14, paddingTop: insets.top + 6, paddingBottom: 48,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }}
    showsVerticalScrollIndicator={false}
  >
    <ScreenHeader title={justFinished ? 'ГҮЙЛТ ДУУСЛАА!' : 'ГҮЙЛТ'} onBack={onBack} />
    <View style={{ alignItems: 'center', marginTop: -8 }}>
      <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{runTitleUB(startedAt)}</Text>
      <Text style={styles.small} numberOfLines={1} maxFontSizeMultiplier={1.2}>{formatRunStartUB(startedAt)}</Text>
    </View>

    {route.length
      ? <View style={styles.summaryMap}>
        <WorldMap locationPayload={locationPayload} route={route} territory={territory ?? undefined} />
        {fresh > 0 && <View pointerEvents="none" style={styles.mapChip}><Chip icon="flag" label={`+${fresh} ШИНЭ НУТАГ`} tone="solid" /></View>}
      </View>
      : <Card><Text style={styles.small}>{runCopy.summary.noRoute}</Text></Card>}

    {fresh > 0 && <CelebratingRunner label={territoryLine} style={styles.runner} />}

    {missions.length > 0 && <ListCard>{missions.map((mission, index) => <MissionRow key={mission.id} mission={mission} done first={index === 0} />)}</ListCard>}

    <Card style={{ padding: 0 }}>
      <View style={styles.statRow}>
        <SummaryStat label="Нийт зай" value={km} unit="км" good={(against.meters ?? 0) > 0}
          note={against.meters !== null && Math.abs(against.meters) >= 10 ? `${against.meters > 0 ? '+' : '−'}${(Math.abs(against.meters) / 1000).toFixed(2)} км өмнөхөөс` : undefined} />
        <View style={styles.statRule} />
        <SummaryStat label="Хугацаа" value={formatDuration(elapsedSeconds)} />
      </View>
      <View style={[styles.statRow, { borderTopWidth: 1, borderTopColor: stride.line }]}>
        <SummaryStat label="Дундаж хурд" value={formatPace(paceSecondsPerKm)} unit="/км" good={pace > 0}
          note={pace ? `${Math.abs(pace)} сек ${pace > 0 ? 'хурдан' : 'удаан'}` : undefined} />
        <View style={styles.statRule} />
        <SummaryStat label="Шинэ нутаг" value={territory ? `+${fresh}` : '—'} note={territory ? `Нийт: ${territory.total}` : undefined} />
      </View>
    </Card>
    {territory === null
      ? <Text style={styles.small}>Энэ гүйлтийн нутаг тоологдоогүй байна.</Text>
      : fresh === 0 && <Text style={styles.small}>Энэ удаа шинэ нутаг нэмэгдсэнгүй. Шинэ гудамжаар гүйгээд үзээрэй.</Text>}

    {splits.length > 1 && <SplitsCard splits={splits} />}
    {against.recent.length > 1 && <RecentChart recent={against.recent} />}
    {!!error && <ErrorNote error={error} />}

    <View style={{ gap: 10, marginTop: 'auto' }}>
      <Button label="БОЛСОН" icon="check" onPress={() => router.navigate('/')} />
      <Button label="ХУВААЛЦАХ" icon="share" tone="outline" onPress={share} />
      <Button label={deleting ? 'Устгаж байна…' : 'Гүйлт устгах'} tone="quiet" disabled={deleting} busy={deleting} onPress={confirmDelete} />
      {notDeleted && <Text style={[styles.small, { color: stride.danger, textAlign: 'center' }]}>Гүйлтийг устгаж чадсангүй. Дахин оролдоно уу.</Text>}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stride.canvas },
  small: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  title: { fontFamily: type.textBold, fontSize: 16, lineHeight: 22, color: stride.ink },

  // Shrinks on short phones so the buttons always stay on screen.
  activeMap: { flex: 1, minHeight: 140 },
  activeChips: { position: 'absolute', top: 12, gap: 8 },
  activeSheet: { marginTop: -16, paddingVertical: 12, gap: 12 },
  activeButtons: { flexDirection: 'row', gap: 10 },
  activeButton: { flex: 1, minHeight: 48, paddingHorizontal: 10 },
  noteLine: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: stride.dangerWash },
  split: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorBox: { borderRadius: 16, backgroundColor: stride.dangerWash, padding: 14, gap: 10 },
  errorText: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 19, color: stride.danger },

  summaryMap: { height: 220, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: stride.line },
  mapChip: { position: 'absolute', top: 10, left: 10 },
  runner: { height: 200, borderRadius: 20, borderColor: stride.line },
  statRow: { flexDirection: 'row' },
  stat: { flex: 1, minWidth: 0, padding: 16 },
  statRule: { width: 1, marginVertical: 16, backgroundColor: stride.line },
  chart: { flexDirection: 'row', gap: 12 },
  chartColumn: { flex: 1, minWidth: 0, maxWidth: 72, gap: 3 },
  chartTrack: { height: 110, justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: stride.line, paddingHorizontal: 6 },
});
