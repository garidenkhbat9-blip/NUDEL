import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Icon } from '@/components/ui/icon';
import { Button, Card, Chip, Display, Metric, RingAvatar, RunningMan } from '@/components/ui/stride';
import { formatDuration } from '@/location/run-time';
import { formatKm, formatPace, routeThumbnailPath, type HomeStats, type RoutePoint } from '@/stats/home-stats';
import type { ProfileStats } from '@/stats/profile-stats';
import type { Trends } from '@/stats/trend-stats';
import { interaction, stride, type } from '@/theme/tokens';

export type Runner = { name: string; portrait: string | null };
const pressed = { opacity: interaction.pressOpacity, transform: [{ scale: interaction.pressScale }] };

/** Who you are, the headline, and the shortest way to a run. */
export function HomeHeader({ hello, dateLabel, runner }: { hello: string; dateLabel: string; runner: Runner }) {
  return <View style={{ gap: 10 }}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${runner.name} · Профайл`} onPress={() => router.navigate('/profile')}
        style={({ pressed: down }) => [styles.who, down && pressed]}>
        <RingAvatar portrait={runner.portrait} size={48} />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.hello} numberOfLines={1} maxFontSizeMultiplier={1.2}>{hello}</Text>
          <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.2}>{runner.name}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Гүйлт рүү очих" onPress={() => router.navigate('/run')}
        style={({ pressed: down }) => [styles.quick, down && pressed]}>
        <Icon name="plus" size={18} color={stride.card} />
        <Text style={styles.quickText} numberOfLines={1} maxFontSizeMultiplier={1.15}>Гүйх</Text>
      </Pressable>
    </View>
    <Display size={38} style={{ lineHeight: 46 }}>{'АЛХАМ БҮР\nҮНЭ ЦЭНЭТЭЙ.'}</Display>
    <Text style={styles.date} maxFontSizeMultiplier={1.2}>{dateLabel}</Text>
  </View>;
}

/** The weekly goal counts runs; the bars show where this week's kilometres went. */
export function WeekCard({ week, goal }: { week: HomeStats['week']; goal: HomeStats['goal'] }) {
  const reached = Math.min(1, goal.done / goal.target), longest = Math.max(1, ...week.days.map(day => day.meters));
  const left = goal.target - goal.done;
  return <Card style={styles.week}>
    <View style={{ flex: 1, minWidth: 0, gap: 8 }} accessible
      accessibilityLabel={`7 хоногийн зорилго: ${goal.target} гүйлтээс ${goal.done}. Энэ долоо хоногт ${formatKm(week.meters)} километр`}>
      <Text style={styles.label}>7 ХОНОГИЙН ЗОРИЛГО</Text>
      <Metric value={`${goal.done}/${goal.target}`} unit="гүйлт" size={28} />
      <View style={styles.track}><View style={[styles.fill, { width: `${reached * 100}%` }, reached === 1 && { backgroundColor: stride.mint }]} /></View>
      <Text style={styles.small}>{formatKm(week.meters)} км · {left > 0 ? `${left} гүйлт үлдлээ` : 'Зорилго биеллээ'}</Text>
    </View>
    <View style={styles.bars} accessible={false}>
      {week.days.map((day, index) => <View key={day.label} style={styles.barColumn}>
        <View style={styles.barTrack}>
          {day.meters > 0 && <View style={{ height: `${Math.max(14, day.meters / longest * 100)}%`, borderRadius: 6, backgroundColor: index % 2 ? stride.mint : stride.blue }} />}
        </View>
        <Text style={[styles.barLabel, day.today && { color: stride.blueDeep, fontFamily: type.textBold }]} maxFontSizeMultiplier={1}>{day.label}</Text>
      </View>)}
    </View>
  </Card>;
}

export function RunBanner() {
  return <Pressable accessibilityRole="button" accessibilityLabel="Гүйлт эхлэх дэлгэц рүү очих" onPress={() => router.navigate('/run')}
    style={({ pressed: down }) => [styles.banner, down && pressed]}>
    <Image source={require('../../../assets/images/home-runners.jpg')} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} />
    <View style={styles.bannerPill}>
      <RunningMan size={18} color={stride.card} />
      <Text style={styles.bannerText} maxFontSizeMultiplier={1.15}>Гүйлт эхлэх</Text>
    </View>
  </Pressable>;
}

const LINE_W = 140, LINE_H = 44;
function MonthLine({ line }: { line: number[] }) {
  const top = Math.max(1, line[line.length - 1]);
  // One point on the 1st of the month still needs a line to read as a trend.
  const values = line.length > 1 ? line : [0, line[0] ?? 0];
  const points = values.map((value, index) => [4 + index / (values.length - 1) * (LINE_W - 10), LINE_H - 5 - value / top * (LINE_H - 12)]);
  const path = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [endX, endY] = points[points.length - 1];
  return <Svg width="100%" height={LINE_H} viewBox={`0 0 ${LINE_W} ${LINE_H}`}>
    <Defs><LinearGradient id="month" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={stride.blue} /><Stop offset="1" stopColor={stride.mint} /></LinearGradient></Defs>
    <Path d={path} stroke="url(#month)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Circle cx={endX} cy={endY} r={4} fill={stride.mint} />
  </Svg>;
}

export function TrendCards({ trends, pace }: { trends: Trends; pace: number | null }) {
  const { month, paces } = trends;
  const slow = Math.max(...paces.map(item => item.pace)), fast = Math.min(...paces.map(item => item.pace));
  return <View style={styles.pair}>
    <Card style={styles.half}>
      <Text style={styles.label} numberOfLines={1}>САРЫН НИЙТ</Text>
      <Metric value={formatKm(month.meters)} unit="км" size={26} />
      <View style={styles.chart}>{month.meters > 0 ? <MonthLine line={month.line} /> : <Text style={styles.small}>Энэ сард гүйлт алга</Text>}</View>
      <Text style={styles.small} numberOfLines={1}>{month.runs} гүйлт{month.change !== null && <Text style={month.change >= 0 && { color: stride.green, fontFamily: type.textBold }}> · {month.change > 0 ? '+' : ''}{month.change}%</Text>}</Text>
    </Card>
    <Card style={styles.half}>
      <Text style={styles.label} numberOfLines={1}>ДУНДАЖ ХУРД</Text>
      <Metric value={formatPace(pace)} unit="/км" size={26} />
      <View style={[styles.chart, styles.paceBars]}>
        {paces.length ? paces.map((item, index) => <View key={item.id} style={{ flex: 1, maxWidth: 16, borderRadius: 8,
          height: `${slow === fast ? 70 : 40 + (slow - item.pace) / (slow - fast) * 60}%`,
          backgroundColor: index === paces.length - 1 ? stride.blue : stride.idle }} />) : <Text style={styles.small}>Хэмжсэн хурд алга</Text>}
      </View>
      <Text style={styles.small} numberOfLines={1}>{paces.length ? `Сүүлийн ${paces.length} гүйлт` : '—'}</Text>
    </Card>
  </View>;
}

type Run = ProfileStats['runs'][number];
const openRun = (run: Run) => router.navigate({ pathname: '/run', params: { runId: run.id } });

function Fact({ icon, text }: { icon: 'route' | 'clock' | 'pace'; text: string }) {
  return <View style={styles.fact}><Icon name={icon} size={15} color={stride.faint} /><Text style={styles.factText} maxFontSizeMultiplier={1.15}>{text}</Text></View>;
}

const MAP = 200;
/** The newest run, with its real path drawn large. */
export function LastRunCard({ run, route }: { run: Run; route: readonly RoutePoint[] | undefined }) {
  const path = route ? routeThumbnailPath(route, MAP, 26) : '';
  return <Pressable accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ" onPress={() => openRun(run)} style={({ pressed: down }) => down && pressed}>
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      {!!path && <View style={styles.map}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${MAP} ${MAP}`}>
          <Path d={path} stroke={stride.card} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d={path} stroke={stride.blue} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>}
      {!!run.fresh && <Chip icon="flag" label={`+${run.fresh} шинэ нутаг`} tone="solid" style={path ? styles.mapChip : { margin: 16, marginBottom: 0 }} />}
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={styles.label} numberOfLines={1}>СҮҮЛИЙН ГҮЙЛТ · {run.when.toUpperCase()}</Text>
        <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.title}</Text>
        <View style={styles.facts}>
          <Fact icon="route" text={`${formatKm(run.meters)} км`} />
          <Fact icon="clock" text={formatDuration(run.seconds)} />
          <Fact icon="pace" text={`${formatPace(run.paceSecondsPerKm)} /км`} />
        </View>
      </View>
    </Card>
  </Pressable>;
}

const THUMB = 48;
/** One saved run as a list row. */
export function RunRow({ run, route, first }: { run: Run; route: readonly RoutePoint[] | undefined; first?: boolean }) {
  const path = route ? routeThumbnailPath(route, THUMB, 8) : '';
  return <Pressable accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ" onPress={() => openRun(run)}
    style={({ pressed: down }) => [styles.row, !first && styles.rowLine, down && { backgroundColor: stride.wash }]}>
    <View style={styles.thumb}>
      {path ? <Svg width={THUMB} height={THUMB}><Path d={path} stroke={stride.blue} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        : <Icon name="route" size={18} color={stride.faint} />}
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.rowTitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.title}</Text>
      <Text style={styles.small} numberOfLines={1} maxFontSizeMultiplier={1.2}>{run.when} · {formatDuration(run.seconds)}</Text>
    </View>
    <View style={{ alignItems: 'flex-end' }}>
      <Metric value={formatKm(run.meters)} unit="км" size={16} />
      {!!run.fresh && <Text style={[styles.small, { color: stride.green }]} maxFontSizeMultiplier={1.1}>+{run.fresh} нутаг</Text>}
    </View>
  </Pressable>;
}

export function TerritoryCard({ total, fresh }: { total: number; fresh: number }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Миний нутаг ${total}, энэ долоо хоногт ${fresh} шинэ. Эрэмбэ нээх`}
    onPress={() => router.navigate('/leaderboard')} style={({ pressed: down }) => down && pressed}>
    <Card style={styles.territory}>
      <View style={styles.territoryMark}><Icon name="flag" size={22} color={stride.blueDeep} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>МИНИЙ НУТАГ</Text>
        <Metric value={String(total)} unit={fresh > 0 ? `нутаг · энэ 7 хоногт +${fresh}` : 'нутаг'} size={22} />
      </View>
      <Icon name="chevron" size={20} color={stride.faint} />
    </Card>
  </Pressable>;
}

/** No runs yet: say so plainly and point at the one thing worth doing. */
export function FeedEmpty() {
  return <Card style={{ gap: 10 }}>
    <Display size={20}>ЭХНИЙ ГҮЙЛТ ХҮЛЭЭЖ БАЙНА</Display>
    <Text style={styles.body}>Гүйлт бүр энд бичигдэж, туулсан зам чинь нутаг болно.</Text>
    <Button label="Гүйлт эхлэх" onPress={() => router.navigate('/run')} />
  </Card>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  hello: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  name: { fontFamily: type.textBold, fontSize: 16, lineHeight: 21, color: stride.ink },
  quick: { minHeight: 48, borderRadius: 24, backgroundColor: stride.blue, paddingLeft: 14, paddingRight: 18, flexDirection: 'row', alignItems: 'center', gap: 6 },
  quickText: { fontFamily: type.textBold, fontSize: 14, lineHeight: 19, color: stride.card },
  date: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 14, backgroundColor: stride.line, paddingHorizontal: 12, paddingVertical: 5, fontFamily: type.textSemibold, fontSize: 12, lineHeight: 17, color: stride.muted },

  label: { fontFamily: type.textBold, fontSize: 12, lineHeight: 17, letterSpacing: 0.4, color: stride.muted },
  small: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 17, color: stride.muted },
  body: { fontFamily: type.textRegular, fontSize: 14, lineHeight: 20, color: stride.muted },
  title: { fontFamily: type.textBold, fontSize: 18, lineHeight: 24, color: stride.ink },

  week: { flexDirection: 'row', gap: 16 },
  track: { height: 10, borderRadius: 5, backgroundColor: stride.track, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: stride.blue },
  bars: { flexDirection: 'row', gap: 6 },
  barColumn: { width: 17, alignItems: 'center', gap: 4 },
  barTrack: { flex: 1, minHeight: 64, width: 11, borderRadius: 6, backgroundColor: stride.track, justifyContent: 'flex-end', overflow: 'hidden' },
  barLabel: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 15, color: stride.muted },

  banner: { height: 172, borderRadius: 20, overflow: 'hidden', backgroundColor: stride.idle, justifyContent: 'flex-end', padding: 12 },
  bannerPill: { alignSelf: 'flex-start', minHeight: 40, borderRadius: 20, backgroundColor: stride.ink, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerText: { fontFamily: type.textBold, fontSize: 13, lineHeight: 18, color: stride.card },

  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, minWidth: 0, padding: 14, gap: 4 },
  chart: { height: 50, justifyContent: 'center' },
  paceBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-start', gap: 6, paddingBottom: 4 },

  map: { height: 190, backgroundColor: stride.blueWash },
  mapChip: { position: 'absolute', top: 12, right: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  factText: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.muted, fontVariant: ['tabular-nums'] },

  row: { minHeight: 68, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: stride.line },
  rowTitle: { fontFamily: type.textBold, fontSize: 14, lineHeight: 19, color: stride.ink },
  thumb: { width: THUMB, height: THUMB, borderRadius: 14, backgroundColor: stride.blueWash, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  territory: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  territoryMark: { width: 48, height: 48, borderRadius: 24, backgroundColor: stride.blueWash, alignItems: 'center', justifyContent: 'center' },
});
