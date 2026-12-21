import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Icon } from '@/components/ui/icon';
import { formatDuration } from '@/location/run-time';
import { formatKm, formatPace, routeThumbnailPath, type HomeStats, type RoutePoint } from '@/stats/home-stats';
import type { ProfileStats } from '@/stats/profile-stats';
import {
  alpha, elevation, interaction, metric, palette, radii, space, surface, type,
} from '@/theme/tokens';

const t = {
  regular: { fontFamily: type.textRegular },
  medium: { fontFamily: type.textMedium },
  semibold: { fontFamily: type.textSemibold },
  bold: { fontFamily: type.textBold },
  number: { fontFamily: type.number, fontVariant: ['tabular-nums'] as const },
};

export type Runner = { name: string; portrait: string | null };

function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

function Avatar({ runner, size }: { runner: Runner; size: number }) {
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {runner.portrait
      ? <Image source={{ uri: runner.portrait }} contentFit="contain" style={styles.avatarImage} accessible={false} />
      : <Icon name="profile" size={Math.round(size * 0.46)} color={palette.nightMuted} />}
  </View>;
}

/** NUDEL wordmark, the day, and the runner you are wearing. */
export function HomeHeader({ dateLabel, runner }: { dateLabel: string; runner: Runner }) {
  return <View style={styles.header}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>NUDEL</Text>
      <Text style={styles.date} maxFontSizeMultiplier={1.3}>{dateLabel}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`${runner.name} · Миний хуудас`}
      onPress={() => router.navigate('/profile')} hitSlop={6}
      style={({ pressed }) => [pressed && styles.pressed]}>
      <Avatar runner={runner} size={46} />
    </Pressable>
  </View>;
}

const HEX_R = 11;
const HEX_W = Math.sqrt(3) * HEX_R;
const comb = [
  { x: 14, y: 13, o: 0.22 }, { x: 14 + HEX_W, y: 13, o: 0.4 },
  { x: 14 + HEX_W / 2, y: 29, o: 0.62 }, { x: 14 + HEX_W * 1.5, y: 29, o: 1 },
];

/**
 * One compact strip, not a dashboard: the week so far, the territory you hold,
 * and how close the weekly goal is. Territory opens the standings.
 */
export function ProgressStrip({ week, goal, territoryTotal, territoryThisWeek }: {
  week: HomeStats['week']; goal: HomeStats['goal']; territoryTotal: number; territoryThisWeek: number;
}) {
  const reached = Math.min(1, goal.done / goal.target);
  return <View style={styles.strip}>
    <Svg width={14 + HEX_W * 1.5 + HEX_R} height={44} style={styles.comb} accessible={false}>
      {comb.map((cell, index) => <Polygon key={index} points={hexPoints(cell.x, cell.y, HEX_R - 1)}
        fill={palette.mint} fillOpacity={cell.o} />)}
    </Svg>

    <View style={styles.stripRow}>
      <View style={styles.stripCell} accessible accessibilityLabel={`Энэ долоо хоногт ${formatKm(week.meters)} километр`}>
        <Text style={styles.stripNumber} maxFontSizeMultiplier={1.2}>{formatKm(week.meters)}</Text>
        <Text style={styles.stripLabel} numberOfLines={1}>км · 7 хоног</Text>
      </View>
      <View style={styles.stripRule} />
      <View style={styles.stripCell} accessible accessibilityLabel={`Энэ долоо хоногт ${week.runs} гүйлт`}>
        <Text style={styles.stripNumber} maxFontSizeMultiplier={1.2}>{week.runs}</Text>
        <Text style={styles.stripLabel} numberOfLines={1}>гүйлт</Text>
      </View>
      <View style={styles.stripRule} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Нутаг: ${territoryTotal} нүд, энэ долоо хоногт ${territoryThisWeek} шинэ. Чансаа нээх`}
        onPress={() => router.navigate('/leaderboard')} hitSlop={8}
        style={({ pressed }) => [styles.stripCell, pressed && styles.pressed]}>
        <Text style={[styles.stripNumber, { color: palette.gold }]} maxFontSizeMultiplier={1.2}>{territoryTotal}</Text>
        <Text style={styles.stripLabel} numberOfLines={1}>нутаг{territoryThisWeek > 0 ? ` · +${territoryThisWeek}` : ''}</Text>
      </Pressable>
    </View>

    <View accessible accessibilityLabel={`Долоо хоногийн зорилго: ${goal.done}/${goal.target} гүйлт`} style={styles.goal}>
      <View style={styles.progress}><View style={[styles.progressFill, { width: `${reached * 100}%` }]} /></View>
      <Text style={styles.goalText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{goal.done}/{goal.target}</Text>
    </View>
  </View>;
}

export function FeedLabel({ count }: { count: number }) {
  return <View style={styles.feedLabel}>
    <Text style={styles.feedTitle} maxFontSizeMultiplier={1.3}>Сүүлийн үйл явдал</Text>
    {count > 0 && <Text style={styles.feedCount} maxFontSizeMultiplier={1.3}>{count}</Text>}
  </View>;
}

const THUMB = 76;

/** One run, the way the runner would retell it: who, when, how far, how fast. */
export function FeedItem({ run, route, runner }: {
  run: ProfileStats['runs'][number]; route: readonly RoutePoint[] | undefined; runner: Runner;
}) {
  const path = route ? routeThumbnailPath(route, THUMB, 12) : '';
  return <Pressable accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ"
    onPress={() => router.navigate({ pathname: '/run', params: { runId: run.id } })}
    style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
    <View style={styles.itemTop}>
      <Avatar runner={runner} size={34} />
      <Text style={styles.itemName} numberOfLines={1} maxFontSizeMultiplier={1.3}>{runner.name}</Text>
      <Text style={styles.itemWhen} numberOfLines={1} maxFontSizeMultiplier={1.3}>{run.when}</Text>
    </View>

    <View style={styles.itemBody}>
      <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
        <Text style={styles.itemTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>{run.title}</Text>
        <View style={styles.metrics}>
          <View style={styles.metricCell}>
            <Text style={styles.metricValue} maxFontSizeMultiplier={1.2}>{formatKm(run.meters)}</Text>
            <Text style={styles.metricLabel} numberOfLines={1}>км</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricValue} maxFontSizeMultiplier={1.2}>{formatDuration(run.seconds)}</Text>
            <Text style={styles.metricLabel} numberOfLines={1}>хугацаа</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricValue} maxFontSizeMultiplier={1.2}>{formatPace(run.paceSecondsPerKm)}</Text>
            <Text style={styles.metricLabel} numberOfLines={1}>/км</Text>
          </View>
        </View>
      </View>
      <View style={styles.thumb}>
        {path
          ? <Svg width={THUMB} height={THUMB}><Path d={path} stroke={palette.mint} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
          : <Icon name="world" size={20} color={palette.nightMuted} />}
      </View>
    </View>

    {run.fresh !== null && run.fresh > 0 && <View style={styles.capture}>
      <Text style={styles.captureText} maxFontSizeMultiplier={1.2}>+{run.fresh} шинэ нутаг эзэлсэн</Text>
    </View>}
  </Pressable>;
}

/** No runs yet: say so plainly and point at the one thing worth doing. */
export function FeedEmpty() {
  return <View style={styles.empty}>
    <View style={styles.emptyMark}><Icon name="play" size={22} color={palette.mint} /></View>
    <Text style={styles.emptyTitle} maxFontSizeMultiplier={1.3}>Эхний гүйлт хүлээгдэж байна</Text>
    <Text style={styles.emptyBody} maxFontSizeMultiplier={1.3}>
      Гүйлт бүр энд бичигдэж, туулсан зам чинь нутаг болно.
    </Text>
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/run')}
      style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}>
      <Text style={styles.emptyActionText} maxFontSizeMultiplier={1.2}>Гүйлт эхлүүлэх</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  pressed: { opacity: interaction.pressOpacity, transform: [{ scale: interaction.pressScale }] },

  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wordmark: { fontFamily: type.bold, fontSize: 22, lineHeight: 26, letterSpacing: 3, color: palette.ink },
  date: { ...t.medium, fontSize: 13, lineHeight: 18, color: palette.muted },
  avatar: { backgroundColor: surface.hero, borderWidth: 1, borderColor: alpha(palette.mint, 0.45), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },

  // The only element on Home carrying real depth.
  strip: { borderRadius: radii.lg, backgroundColor: surface.hero, padding: space.md, paddingTop: space.md + 2, gap: space.md, overflow: 'hidden', ...elevation.high },
  comb: { position: 'absolute', top: 10, right: 12 },
  stripRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stripCell: { flex: 1, minWidth: 0, gap: 2 },
  stripRule: { width: 1, alignSelf: 'stretch', backgroundColor: palette.nightLine, marginHorizontal: space.sm },
  stripNumber: { ...t.number, ...metric.small, color: palette.pearl },
  stripLabel: { ...t.medium, fontSize: 12, lineHeight: 16, color: palette.nightMuted },
  goal: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  progress: { flex: 1, height: 5, borderRadius: 3, backgroundColor: palette.nightLine, overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 3, backgroundColor: palette.mint },
  goalText: { ...t.number, fontSize: 13, color: palette.nightMuted },

  feedLabel: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xs },
  feedTitle: { ...t.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: palette.ink },
  feedCount: { ...t.number, fontSize: 13, color: palette.muted },

  item: { borderRadius: radii.md, backgroundColor: surface.card, borderWidth: 1, borderColor: surface.line, padding: space.md, gap: space.sm + 4, ...elevation.low },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemName: { ...t.semibold, fontSize: 14, lineHeight: 19, color: palette.ink, flexShrink: 1 },
  itemWhen: { ...t.regular, fontSize: 13, lineHeight: 18, color: palette.muted, marginLeft: 'auto' },
  itemBody: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  itemTitle: { ...t.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: palette.ink },
  metrics: { flexDirection: 'row', gap: space.md },
  metricCell: { minWidth: 0, gap: 1 },
  metricValue: { ...t.number, fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: palette.ink },
  metricLabel: { ...t.medium, fontSize: 11, lineHeight: 15, color: palette.muted },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.sm, backgroundColor: surface.hero, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  capture: { alignSelf: 'flex-start', paddingHorizontal: 11, minHeight: 26, justifyContent: 'center', borderRadius: radii.pill, backgroundColor: alpha(palette.gold, 0.22) },
  captureText: { ...t.semibold, fontSize: 12, lineHeight: 16, color: palette.coralInk },

  empty: { borderRadius: radii.md, backgroundColor: surface.card, borderWidth: 1, borderColor: surface.line, padding: space.lg, alignItems: 'center', gap: space.sm, ...elevation.low },
  emptyMark: { width: 52, height: 52, borderRadius: 26, backgroundColor: surface.hero, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { ...t.semibold, fontSize: 16, lineHeight: 21, color: palette.ink, textAlign: 'center' },
  emptyBody: { ...t.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center' },
  emptyAction: { marginTop: space.xs, minHeight: 44, paddingHorizontal: space.lg, justifyContent: 'center', borderRadius: radii.pill, backgroundColor: palette.mint },
  emptyActionText: { ...t.semibold, fontSize: 15, color: palette.ink },
});
