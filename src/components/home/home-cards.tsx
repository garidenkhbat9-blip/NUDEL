import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Icon } from '@/components/ui/icon';
import { formatDuration } from '@/location/run-time';
import type { RecordedRoutePoint } from '@/location/route-recording';
import {
  formatHoursMinutes, formatKm, formatPace, routeThumbnailPath, type HomeStats,
} from '@/stats/home-stats';
import { palette, type } from '@/theme/tokens';

const t = {
  regular: { fontFamily: type.textRegular },
  medium: { fontFamily: type.textMedium },
  semibold: { fontFamily: type.textSemibold },
  bold: { fontFamily: type.textBold },
  number: { fontFamily: type.number, fontVariant: ['tabular-nums'] as const },
};

function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

// A small honeycomb: rows of 3, 3 and 2, pointy-top, one gold cell.
const HEX_R = 14;
const HEX_W = Math.sqrt(3) * HEX_R;
const honeycomb: { x: number; y: number; fill: string }[] = [
  { x: 16, y: 16, fill: palette.nightSurface }, { x: 16 + HEX_W, y: 16, fill: palette.mint }, { x: 16 + HEX_W * 2, y: 16, fill: palette.mint },
  { x: 16 + HEX_W / 2, y: 37, fill: palette.mint }, { x: 16 + HEX_W * 1.5, y: 37, fill: palette.gold }, { x: 16 + HEX_W * 2.5, y: 37, fill: palette.mint },
  { x: 16 + HEX_W, y: 58, fill: palette.mint }, { x: 16 + HEX_W * 2, y: 58, fill: palette.nightSurface },
];

export function HomeHeader({ dateLabel }: { dateLabel: string }) {
  return <View style={styles.header}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.date} maxFontSizeMultiplier={1.3}>{dateLabel}</Text>
      <Text style={styles.greeting} maxFontSizeMultiplier={1.3}>Сайн байна уу</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Миний хуудас" onPress={() => router.navigate('/profile')}
      hitSlop={4} style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}>
      <Icon name="profile" size={22} color={palette.ink} />
    </Pressable>
  </View>;
}

export function TerritoryCard({ total, thisWeek }: { total: number; thisWeek: number }) {
  return <View style={styles.territory}>
    <Svg width={16 + HEX_W * 2.5 + HEX_R} height={74} style={styles.honeycomb} accessible={false}>
      {honeycomb.map((cell, index) => <Polygon key={index} points={hexPoints(cell.x, cell.y, HEX_R - 1.5)} fill={cell.fill} />)}
    </Svg>
    <Text style={styles.territoryLabel} maxFontSizeMultiplier={1.3}>Таны нутаг</Text>
    <View style={styles.territoryValue} accessible accessibilityLabel={`${total} зургаан өнцөгт`}>
      <Text style={styles.territoryNumber} maxFontSizeMultiplier={1.2}>{total}</Text>
      <Text style={styles.territoryUnit} maxFontSizeMultiplier={1.3}>зургаан өнцөгт</Text>
    </View>
    <View style={styles.pills}>
      <View style={[styles.pill, { backgroundColor: palette.mint }]}>
        <Text style={[styles.pillText, { color: palette.ink }]} maxFontSizeMultiplier={1.3}>+{thisWeek} энэ долоо хоногт</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/leaderboard')} hitSlop={10}
        style={({ pressed }) => [styles.pill, { backgroundColor: palette.nightSurface }, pressed && styles.pressed]}>
        <Text style={[styles.pillText, { color: palette.pearl }]} maxFontSizeMultiplier={1.3}>Чансаа</Text>
      </Pressable>
    </View>
  </View>;
}

const BAR_AREA = 64;

export function WeekCard({ week }: { week: HomeStats['week'] }) {
  const most = Math.max(...week.days.map(day => day.meters), 1);
  return <View style={styles.week}>
    <View style={styles.weekTop}>
      <View>
        <Text style={styles.cardLabel} maxFontSizeMultiplier={1.3}>Энэ долоо хоног</Text>
        <View style={styles.inline}>
          <Text style={styles.weekKm} maxFontSizeMultiplier={1.2}>{formatKm(week.meters)}</Text>
          <Text style={styles.weekUnit}>км</Text>
        </View>
      </View>
      <Text style={styles.weekMeta} maxFontSizeMultiplier={1.3}>{week.runs} гүйлт / {formatHoursMinutes(week.seconds)}</Text>
    </View>
    <View style={styles.bars}>
      {week.days.map(day => {
        const ran = day.meters > 0;
        const height = ran ? Math.max(10, (BAR_AREA * day.meters) / most) : 6;
        const color = day.today ? palette.mint : ran ? palette.midnight : palette.mist;
        return <View key={day.label} style={styles.dayColumn}
          accessible accessibilityLabel={`${day.label}: ${ran ? `${formatKm(day.meters)} км` : 'гүйгээгүй'}`}>
          <View style={styles.barTrack}><View style={[styles.bar, { height, backgroundColor: color }]} /></View>
          <Text style={[styles.dayLabel, day.today && { color: palette.ink, fontFamily: type.textSemibold }]}>{day.label}</Text>
        </View>;
      })}
    </View>
  </View>;
}

export function StatPair({ streakDays, paceSecondsPerKm }: { streakDays: number; paceSecondsPerKm: number | null }) {
  return <View style={styles.pair}>
    <View style={[styles.small, { backgroundColor: palette.sand }]}>
      <View style={styles.smallTop}>
        <Icon name="spark" size={18} color={palette.coralInk} />
        <Text style={[styles.smallLabel, { color: palette.coralInk }]}>Цуврал</Text>
      </View>
      <View style={styles.inline}>
        <Text style={[styles.smallNumber, { color: palette.coralInk }]} maxFontSizeMultiplier={1.2}>{streakDays}</Text>
        <Text style={[styles.smallUnit, { color: palette.coralInk }]} numberOfLines={1}>өдөр дараалан</Text>
      </View>
    </View>
    <View style={[styles.small, { backgroundColor: palette.lavender }]}>
      <View style={styles.smallTop}>
        <Icon name="clock" size={18} color={palette.violetInk} />
        <Text style={[styles.smallLabel, { color: palette.violetInk }]}>Дундаж хурд</Text>
      </View>
      <View style={styles.inline}>
        <Text style={[styles.smallNumber, { color: palette.violetInk }]} maxFontSizeMultiplier={1.2}>{formatPace(paceSecondsPerKm)}</Text>
        <Text style={[styles.smallUnit, { color: palette.violetInk }]} numberOfLines={1}>/км дундаж</Text>
      </View>
    </View>
  </View>;
}

export function GoalCard({ done, target }: HomeStats['goal']) {
  return <View style={styles.goal} accessible accessibilityLabel={`Энэ долоо хоногт ${target} гүйлт хий: ${done}/${target}`}>
    <View style={styles.goalTop}>
      <Text style={styles.goalText} numberOfLines={1} maxFontSizeMultiplier={1.3}>Энэ долоо хоногт {target} гүйлт хий</Text>
      <Text style={styles.goalCount} maxFontSizeMultiplier={1.2}>{done}/{target}</Text>
    </View>
    <View style={styles.progress}><View style={[styles.progressFill, { width: `${(done / target) * 100}%` }]} /></View>
  </View>;
}

export function LastRunRow({ lastRun, route }: { lastRun: HomeStats['lastRun']; route: readonly RecordedRoutePoint[] }) {
  if (!lastRun) {
    return <Pressable accessibilityRole="button" onPress={() => router.navigate('/run')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.thumb}><Icon name="play" size={22} color={palette.mint} /></View>
      <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>Эхний гүйлтээ хийж нутгаа эзэлээрэй</Text>
      <Icon name="chevron" size={18} color={palette.muted} />
    </Pressable>;
  }
  const path = routeThumbnailPath(route, 48, 9);
  const detail = [lastRun.when, `${formatKm(lastRun.meters)} км`, formatDuration(lastRun.seconds)];
  if (lastRun.fresh !== null) detail.push(`+${lastRun.fresh} нутаг`);
  return <Pressable accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ"
    onPress={() => router.navigate({ pathname: '/run', params: { runId: lastRun.id } })}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.thumb}>
      {path
        ? <Svg width={48} height={48}><Path d={path} stroke={palette.mint} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        : <View style={styles.dot} />}
    </View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.rowTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>{lastRun.title}</Text>
      <Text style={styles.rowDetail} numberOfLines={1} maxFontSizeMultiplier={1.3}>{detail.join(' · ')}</Text>
    </View>
    <Icon name="chevron" size={18} color={palette.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { ...t.medium, fontSize: 13, lineHeight: 18, color: palette.muted },
  greeting: { ...t.bold, fontSize: 22, lineHeight: 28, color: palette.ink },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },

  territory: { height: 168, borderRadius: 28, backgroundColor: palette.midnight, padding: 20, overflow: 'hidden' },
  honeycomb: { position: 'absolute', top: 18, right: 14 },
  territoryLabel: { ...t.medium, fontSize: 13, lineHeight: 18, color: palette.nightMuted },
  territoryValue: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 },
  territoryNumber: { ...t.number, fontSize: 60, lineHeight: 68, letterSpacing: -2.5, color: palette.pearl },
  territoryUnit: { ...t.medium, fontSize: 15, lineHeight: 20, color: palette.nightMuted },
  pills: { position: 'absolute', left: 20, bottom: 18, flexDirection: 'row', gap: 8 },
  pill: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center' },
  pillText: { ...t.semibold, fontSize: 12, lineHeight: 16 },

  week: { height: 184, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, padding: 18 },
  weekTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardLabel: { ...t.medium, fontSize: 13, lineHeight: 18, color: palette.muted },
  weekKm: { ...t.number, fontSize: 34, lineHeight: 40, letterSpacing: -1, color: palette.ink },
  weekUnit: { ...t.medium, fontSize: 15, color: palette.muted },
  weekMeta: { ...t.medium, fontSize: 13, lineHeight: 18, color: palette.muted },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8 },
  dayColumn: { flex: 1, alignItems: 'center', gap: 6 },
  barTrack: { height: BAR_AREA, justifyContent: 'flex-end' },
  bar: { width: 22, borderRadius: 6 },
  dayLabel: { ...t.medium, fontSize: 11, lineHeight: 14, color: palette.muted },

  pair: { flexDirection: 'row', gap: 12 },
  small: { flex: 1, height: 88, borderRadius: 22, padding: 14, justifyContent: 'space-between' },
  smallTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallLabel: { ...t.semibold, fontSize: 13, lineHeight: 18 },
  smallNumber: { ...t.number, fontSize: 24, lineHeight: 28, letterSpacing: -0.5 },
  smallUnit: { ...t.medium, fontSize: 12, lineHeight: 16, flexShrink: 1 },

  goal: { height: 72, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 16, justifyContent: 'center', gap: 10 },
  goalTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  goalText: { ...t.semibold, fontSize: 14, lineHeight: 20, color: palette.ink, flexShrink: 1 },
  goalCount: { ...t.number, fontSize: 15, color: palette.ink },
  progress: { height: 6, borderRadius: 3, backgroundColor: palette.mist, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: palette.mint },

  row: { minHeight: 72, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 48, height: 48, borderRadius: 14, backgroundColor: palette.midnight, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.mint },
  rowTitle: { ...t.semibold, fontSize: 15, lineHeight: 20, color: palette.ink },
  rowDetail: { ...t.regular, fontSize: 13, lineHeight: 18, color: palette.muted },
});
