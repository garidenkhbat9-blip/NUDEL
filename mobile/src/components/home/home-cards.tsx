import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { figures } from '@/characters/figures';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Display, HexField, Metric, Press, RingAvatar, RunningMan } from '@/components/ui/stride';
import { formatDuration } from '@/location/run-time';
import { formatDistance, formatPace, routeThumbnailPath, type HomeStats, type RoutePoint } from '@/stats/home-stats';
import type { ProfileStats } from '@/stats/profile-stats';
import type { Trends } from '@/stats/trend-stats';
import { alpha, elevation, radii, space, stride, type } from '@/theme/tokens';

/** `figure` is `<characterId>-<outfitId>`; null until a runner is chosen. */
export type Runner = { name: string | null; portrait: string | null; figure: string | null };
/** Stands in before a runner is chosen, and is labelled as a choice still to make. */
const FIRST_FIGURE = 'urban-look-1';

export function HomeHeader({ hello, dateLabel, runner }: { hello: string; dateLabel: string; runner: Runner }) {
  return <View style={styles.header}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.hello} numberOfLines={1} maxFontSizeMultiplier={1.3}>{hello} {runner.name ?? 'гүйгч'}</Text>
      <Text style={styles.small} numberOfLines={1} maxFontSizeMultiplier={1.3}>{dateLabel}</Text>
    </View>
    <Press accessibilityRole="button" accessibilityLabel="Профайл нээх" onPress={() => router.navigate('/profile')} hitSlop={4}>
      <RingAvatar portrait={runner.portrait} size={44} />
    </Press>
  </View>;
}

/** The screen's one lead: your runner, this week's goal, and the one thing to do. */
export function RunHero({ goal, runner }: { goal: HomeStats['goal']; runner: Runner }) {
  const left = goal.target - goal.done;
  return <View style={[styles.hero, elevation.high]}>
    <View style={styles.heroClip}><HexField /></View>
    <View style={styles.heroTop}>
      <View style={styles.heroText}>
        <Display size={30} style={styles.headline}>{'АЛХАМ БҮР\nҮНЭ ЦЭНЭТЭЙ'}</Display>
        <View accessible accessibilityLabel={`7 хоногийн зорилго: ${goal.target} гүйлтээс ${goal.done}`} style={{ gap: space.sm }}>
          <View style={styles.pips}>
            {Array.from({ length: goal.target }, (_, index) => <View key={index} style={[styles.pip, index < goal.done && { backgroundColor: stride.mint }]} />)}
          </View>
          <Text style={styles.heroNote} maxFontSizeMultiplier={1.2}>{left > 0 ? `Энэ 7 хоногт ${left} гүйлт үлдлээ` : '7 хоногийн зорилго биеллээ'}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={runner.name ? `${runner.name}. Дүр солих` : 'Дүрээ сонгох'} onPress={() => router.navigate('/runner')} style={styles.figure}>
        <Image source={figures[runner.figure ?? FIRST_FIGURE] ?? figures[FIRST_FIGURE]} contentFit="contain" contentPosition="bottom" style={{ flex: 1 }} accessible={false} />
      </Pressable>
    </View>
    {!runner.figure && <Text style={styles.choose} maxFontSizeMultiplier={1.15}>Дүрээ сонгоорой</Text>}
    <Press accessibilityRole="button" accessibilityLabel="Гүйлт эхлэх дэлгэц рүү очих" onPress={() => router.navigate('/run')} style={styles.start}>
      <RunningMan size={22} color={stride.onWhite} />
      <Text style={styles.startText} maxFontSizeMultiplier={1.15}>ГҮЙЛТ ЭХЛЭХ</Text>
    </Press>
  </View>;
}

const BAR = 72;
/** Where this week's distance went, day by day. An empty day is a dot, not an empty bar. */
export function WeekCard({ week }: { week: HomeStats['week'] }) {
  const longest = Math.max(1, ...week.days.map(day => day.meters)), total = formatDistance(week.meters);
  return <Card style={styles.week}>
    <View style={{ gap: 2 }} accessible accessibilityLabel={`Энэ 7 хоногт ${total.value} ${total.unit}, ${week.runs} гүйлт`}>
      <Text style={styles.heading}>Энэ 7 хоног</Text>
      <Metric value={total.value} unit={total.unit} size={34} />
      <Text style={styles.small}>{week.runs ? `${week.runs} гүйлт` : 'Гүйлт хараахан алга'}</Text>
    </View>
    <View style={styles.bars} importantForAccessibility="no-hide-descendants">
      {week.days.map(day => <View key={day.label} style={styles.barColumn}>
        <View style={{ width: day.meters > 0 ? 16 : 6, height: day.meters > 0 ? Math.max(16, day.meters / longest * BAR) : 6, borderRadius: radii.pill, backgroundColor: day.meters > 0 ? stride.blue : stride.idle }} />
        <Text style={[styles.barLabel, day.today && { color: stride.blueDeep, fontFamily: type.textBold }]} maxFontSizeMultiplier={1}>{day.label}</Text>
      </View>)}
    </View>
  </Card>;
}

const LINE_W = 140, LINE_H = 40;
function MonthLine({ line }: { line: number[] }) {
  const top = Math.max(1, line[line.length - 1]);
  // One point on the 1st of the month still needs a line to read as a trend.
  const values = line.length > 1 ? line : [0, line[0] ?? 0];
  const points = values.map((value, index) => [4 + index / (values.length - 1) * (LINE_W - 10), LINE_H - 5 - value / top * (LINE_H - 10)]);
  const path = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [endX, endY] = points[points.length - 1];
  return <Svg width="100%" height={LINE_H} viewBox={`0 0 ${LINE_W} ${LINE_H}`}>
    <Defs><LinearGradient id="month" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={stride.blue} /><Stop offset="1" stopColor={stride.mint} /></LinearGradient></Defs>
    <Path d={path} stroke="url(#month)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Circle cx={endX} cy={endY} r={4} fill={stride.mint} />
  </Svg>;
}

/** Month and pace need real distance to mean anything; until then one line says when they arrive. */
export function TrendCard({ trends }: { trends: Trends }) {
  const { month, paces, pace } = trends, total = formatDistance(month.meters);
  if (pace === null) return <Card style={styles.soon}>
    <View style={styles.mark}><Icon name="trend" size={22} color={stride.blueDeep} /></View>
    <View style={{ flex: 1 }}>
      <Text style={styles.heading}>Энэ сар: {total.value} {total.unit}</Text>
      <Text style={styles.small}>500 метрээс урт гүйлт хийхэд хурд, ахиц чинь энд гарна.</Text>
    </View>
  </Card>;
  const slow = Math.max(...paces.map(item => item.pace)), fast = Math.min(...paces.map(item => item.pace));
  return <Card style={styles.pair}>
    <View style={styles.half}>
      <Text style={styles.heading} numberOfLines={1}>Энэ сар</Text>
      <Metric value={total.value} unit={total.unit} size={26} />
      <View style={styles.chart}>{month.meters > 0 && <MonthLine line={month.line} />}</View>
      <Text style={styles.small} numberOfLines={1}>{month.runs} гүйлт{month.change !== null && <Text style={month.change >= 0 && { color: stride.green, fontFamily: type.textBold }}> · {month.change > 0 ? '+' : ''}{month.change}%</Text>}</Text>
    </View>
    <View style={styles.rule} />
    <View style={styles.half}>
      <Text style={styles.heading} numberOfLines={1}>Дундаж хурд</Text>
      <Metric value={formatPace(pace)} unit="/км" size={26} />
      <View style={[styles.chart, styles.paceBars]}>
        {paces.map((item, index) => <View key={item.id} style={{ flex: 1, maxWidth: 14, borderRadius: radii.pill,
          height: `${slow === fast ? 70 : 40 + (slow - item.pace) / (slow - fast) * 60}%`,
          backgroundColor: index === paces.length - 1 ? stride.blue : stride.idle }} />)}
      </View>
      <Text style={styles.small} numberOfLines={1}>Сүүлийн {paces.length} гүйлт</Text>
    </View>
  </Card>;
}

type Run = ProfileStats['runs'][number];
const openRun = (run: Run) => router.navigate({ pathname: '/run', params: { runId: run.id } });

function Fact({ icon, text }: { icon: 'route' | 'clock' | 'pace'; text: string }) {
  return <View style={styles.fact}><Icon name={icon} size={15} color={stride.faint} /><Text style={styles.factText} maxFontSizeMultiplier={1.15}>{text}</Text></View>;
}

const MAP = 200;
/** The newest run, with its real path drawn large. */
export function LastRunCard({ run, route }: { run: Run; route: readonly RoutePoint[] | undefined }) {
  // A few metres of GPS drift would be blown up into a route that never happened.
  const path = route && run.meters >= 100 ? routeThumbnailPath(route, MAP, 26) : '';
  const distance = formatDistance(run.meters), pace = formatPace(run.paceSecondsPerKm);
  return <Press accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ" onPress={() => openRun(run)}>
    <Card level="mid" style={{ padding: 0 }}>
      {!!path && <View style={styles.map}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${MAP} ${MAP}`}>
          <Path d={path} stroke={stride.card} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d={path} stroke={stride.blue} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
        {!!run.fresh && <Chip icon="flag" label={`+${run.fresh} шинэ нутаг`} tone="solid" style={styles.mapChip} />}
      </View>}
      <View style={{ padding: space.md, gap: space.sm }}>
        <View style={styles.between}>
          <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.title}</Text>
          <Text style={styles.small} numberOfLines={1}>{run.when}</Text>
        </View>
        <View style={styles.facts}>
          <Fact icon="route" text={`${distance.value} ${distance.unit}`} />
          <Fact icon="clock" text={formatDuration(run.seconds)} />
          {pace !== '—' && <Fact icon="pace" text={`${pace} /км`} />}
          {!path && !!run.fresh && <Text style={[styles.factText, { color: stride.green }]}>+{run.fresh} нутаг</Text>}
        </View>
      </View>
    </Card>
  </Press>;
}

const THUMB = 48;
/** One saved run as a list row. */
export function RunRow({ run, route, first }: { run: Run; route: readonly RoutePoint[] | undefined; first?: boolean }) {
  const path = route && run.meters >= 100 ? routeThumbnailPath(route, THUMB, 8) : '', distance = formatDistance(run.meters);
  return <Pressable accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ" onPress={() => openRun(run)}
    style={({ pressed: down }) => [styles.row, down && { backgroundColor: stride.wash }]}>
    <View style={styles.thumb}>
      {path ? <Svg width={THUMB} height={THUMB}><Path d={path} stroke={stride.blue} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        : <Icon name="route" size={18} color={stride.blueDeep} />}
    </View>
    {/* The rule starts at the text, as in a native list. */}
    <View style={[styles.rowBody, !first && styles.rowLine]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.title}</Text>
        <Text style={styles.small} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.when} · {formatDuration(run.seconds)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Metric value={distance.value} unit={distance.unit} size={16} />
        {!!run.fresh && <Text style={[styles.small, { color: stride.green }]} maxFontSizeMultiplier={1.1}>+{run.fresh} нутаг</Text>}
      </View>
    </View>
  </Pressable>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.section} maxFontSizeMultiplier={1.2}>{children}</Text>;
}

export function TerritoryCard({ total, fresh }: { total: number; fresh: number }) {
  return <Press accessibilityRole="button" accessibilityLabel={`Миний нутаг ${total}, энэ долоо хоногт ${fresh} шинэ. Эрэмбэ нээх`} onPress={() => router.navigate('/leaderboard')}>
    <Card style={styles.soon}>
      <View style={styles.mark}><Icon name="flag" size={22} color={stride.blueDeep} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.heading}>Миний нутаг</Text>
        <Text style={styles.small}>{fresh > 0 ? `Энэ 7 хоногт +${fresh} шинэ` : 'Шинэ гудамжаар гүйж нэмээрэй'}</Text>
      </View>
      <Metric value={String(total)} size={26} />
      <Icon name="chevron" size={18} color={stride.faint} />
    </Card>
  </Press>;
}

const styles = StyleSheet.create({
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
  hello: { fontFamily: type.textBold, fontSize: 17, lineHeight: 23, color: stride.ink },

  small: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  heading: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: stride.ink },
  title: { fontFamily: type.textBold, fontSize: 17, lineHeight: 23, color: stride.ink, flexShrink: 1 },
  section: { fontFamily: type.display, fontSize: 20, lineHeight: 28, color: stride.ink, marginTop: space.sm, marginBottom: -space.xs },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },

  hero: { borderRadius: radii.lg, backgroundColor: stride.blue, padding: space.md },
  heroClip: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', minHeight: 208 },
  heroText: { flex: 1.25, minWidth: 0, justifyContent: 'space-between', paddingTop: space.xs, paddingBottom: space.md },
  headline: { color: stride.onBlue, lineHeight: 38 },
  pips: { flexDirection: 'row', gap: 6 },
  pip: { flex: 1, maxWidth: 40, height: 8, borderRadius: radii.pill, backgroundColor: alpha(stride.onBlue, 0.32) },
  heroNote: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.onBlue },
  figure: { flex: 1, minWidth: 0, marginTop: -space.sm, marginRight: -space.sm, paddingBottom: space.sm },
  choose: { position: 'absolute', right: space.md, bottom: 52 + space.md + space.sm, overflow: 'hidden', borderRadius: radii.sm, backgroundColor: stride.ink, paddingHorizontal: 10, paddingVertical: 4, fontFamily: type.textSemibold, fontSize: 12, lineHeight: 17, color: stride.card },
  start: { minHeight: 52, borderRadius: radii.pill, backgroundColor: stride.onBlue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  startText: { fontFamily: type.textBold, fontSize: 16, lineHeight: 22, letterSpacing: 0.3, color: stride.onWhite },

  week: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barColumn: { width: 20, alignItems: 'center', gap: 6 },
  barLabel: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 15, color: stride.muted },

  pair: { flexDirection: 'row', gap: space.md },
  half: { flex: 1, minWidth: 0, gap: space.xs },
  rule: { width: 1, backgroundColor: stride.line },
  chart: { height: 46, justifyContent: 'center' },
  paceBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-start', gap: 6, paddingBottom: space.xs },

  soon: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 48, height: 48, borderRadius: radii.sm, backgroundColor: stride.blueWash, alignItems: 'center', justifyContent: 'center' },

  map: { height: 180, backgroundColor: stride.blueWash, borderTopLeftRadius: radii.md, borderTopRightRadius: radii.md },
  mapChip: { position: 'absolute', top: 12, right: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  factText: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.muted, fontVariant: ['tabular-nums'] },

  row: { paddingLeft: space.md, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBody: { flex: 1, minWidth: 0, minHeight: 68, paddingRight: space.md, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: stride.idle },
  rowTitle: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: stride.ink },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.sm, backgroundColor: stride.blueWash, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
