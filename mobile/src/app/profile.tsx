import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Polygon } from 'react-native-svg';
import { useEquippedRunner } from '@/characters/equipped';
import { Icon } from '@/components/ui/icon';
import { formatKm, routeThumbnailPath } from '@/stats/home-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { useCloudSyncLabel } from '@/sync/use-cloud-sync';
import { palette, type } from '@/theme/tokens';

/** The bottom bar's Start hexagon rises this far over the screen. */
const BAR_RISE = 30;
const HEX_W = 40;
const HEX_H = 36;
const hexPoints = [[10, 1], [30, 1], [HEX_W - 1, HEX_H / 2], [30, HEX_H - 1], [10, HEX_H - 1], [1, HEX_H / 2]]
  .map(point => point.join(',')).join(' ');

function Total({ label, value, unit, background, ink }: { label: string; value: string; unit?: string; background: string; ink: string }) {
  return <View style={[styles.total, { backgroundColor: background }]} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
    <Text style={[styles.totalLabel, { color: ink }]} numberOfLines={1}>{label}</Text>
    <View style={styles.inline}>
      <Text style={[styles.totalValue, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{value}</Text>
      {!!unit && <Text style={[styles.totalUnit, { color: ink }]}>{unit}</Text>}
    </View>
  </View>;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const equipped = useEquippedRunner();
  const { stats, routes } = useProfileStats();
  const earned = stats.badges.filter(badge => badge.earned).length;
  const cloud = useCloudSyncLabel();

  return <ScrollView
    style={styles.screen}
    contentContainerStyle={[styles.content, {
      paddingTop: insets.top + 24, paddingBottom: 24 + BAR_RISE,
      paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
    }]}
    showsVerticalScrollIndicator={false}
  >
    <View style={styles.header}>
      <View style={styles.avatar}>
        {equipped.portrait
          ? <Image source={{ uri: equipped.portrait }} contentFit="contain" style={styles.avatarImage} accessible={false} />
          : <Icon name="profile" size={28} color={palette.muted} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.3}>{equipped.name ?? 'Зочин гүйгч'}</Text>
        <Text style={styles.since} numberOfLines={1} maxFontSizeMultiplier={1.3}>{stats.since}</Text>
      </View>
    </View>

    <View style={styles.grid}>
      <Total label="Нийт зай" value={formatKm(stats.totalMeters)} unit="км" background={palette.mist} ink={palette.greenInk} />
      <Total label="Гүйлт" value={String(stats.runCount)} background={palette.lavender} ink={palette.violetInk} />
      <Total label="Нутаг" value={String(stats.territoryTotal)} background={palette.sand} ink={palette.coralInk} />
      <Total label="Хамгийн урт" value={formatKm(stats.longestMeters)} unit="км" background={palette.sage} ink={palette.greenInk} />
    </View>

    <View style={styles.badges}>
      <View style={styles.badgesTop}>
        <Text style={styles.cardTitle}>Шагнал</Text>
        <Text style={styles.count}>{earned}/{stats.badges.length}</Text>
      </View>
      <View style={styles.badgeRow}>
        {stats.badges.map(badge => <View key={badge.id} style={styles.badge} accessible
          accessibilityLabel={`${badge.label}: ${badge.earned ? 'авсан' : 'аваагүй'}`}>
          <Svg width={HEX_W} height={HEX_H}>
            {badge.earned
              ? <Polygon points={hexPoints} fill={badge.tone === 'gold' ? palette.gold : palette.mint} />
              : <Polygon points={hexPoints} fill="none" stroke={palette.muted} strokeWidth={1.5} strokeDasharray="4 3" />}
          </Svg>
          <Text style={[styles.badgeLabel, !badge.earned && { color: palette.muted }]} numberOfLines={2}>{badge.label}</Text>
        </View>)}
      </View>
    </View>

    <View style={styles.listHead}>
      <Text style={styles.cardTitle}>Бүх гүйлт</Text>
      <Text style={styles.count}>{stats.runCount}</Text>
    </View>
    {!stats.runs.length && <Text style={styles.empty}>Гүйлт хийгдээгүй байна. Эхний гүйлтээ хийж нутгаа эзэлээрэй.</Text>}
    {stats.runs.map(item => {
      const path = routeThumbnailPath(routes.get(item.id) ?? [], 40, 7);
      return <Pressable key={item.id} accessibilityRole="button" accessibilityHint="Гүйлтийн дэлгэрэнгүйг нээнэ"
        onPress={() => router.navigate({ pathname: '/run', params: { runId: item.id } })}
        style={({ pressed }) => [styles.run, pressed && { opacity: 0.7 }]}>
        <View style={styles.thumb}>
          {path
            ? <Svg width={40} height={40}><Path d={path} stroke={palette.mint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
            : <View style={styles.dot} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.runTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.runDate} numberOfLines={1}>{item.when}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.runKm}>{formatKm(item.meters)} <Text style={styles.runUnit}>км</Text></Text>
          {item.fresh !== null && <Text style={styles.runFresh}>+{item.fresh} нутаг</Text>}
        </View>
      </Pressable>;
    })}
    {cloud && <Text style={styles.cloud} maxFontSizeMultiplier={1.3}>{cloud}</Text>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.pearl },
  content: { gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  header: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 56, height: 64 },
  name: { fontFamily: type.textBold, fontSize: 22, lineHeight: 28, color: palette.ink },
  since: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: palette.muted },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  total: { flexBasis: '45%', flexGrow: 1, height: 76, borderRadius: 20, paddingHorizontal: 16, justifyContent: 'center', gap: 2 },
  totalLabel: { fontFamily: type.textMedium, fontSize: 12, lineHeight: 16 },
  totalValue: { fontFamily: type.number, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, flexShrink: 1 },
  totalUnit: { fontFamily: type.textMedium, fontSize: 13 },

  badges: { height: 126, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 16, paddingVertical: 14, justifyContent: 'space-between' },
  badgesTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: palette.ink },
  count: { fontFamily: type.number, fontSize: 15, color: palette.muted },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  badge: { flex: 1, alignItems: 'center', gap: 4 },
  badgeLabel: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 14, color: palette.ink, textAlign: 'center' },

  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  empty: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 19, color: palette.muted },
  cloud: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: palette.muted, textAlign: 'center', marginTop: 8 },
  run: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.midnight, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.mint },
  runTitle: { fontFamily: type.textSemibold, fontSize: 14, lineHeight: 19, color: palette.ink },
  runDate: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 16, color: palette.muted },
  runKm: { fontFamily: type.number, fontSize: 15, color: palette.ink },
  runUnit: { fontFamily: type.textMedium, fontSize: 12, color: palette.muted },
  runFresh: { fontFamily: type.textMedium, fontSize: 12, lineHeight: 16, color: palette.greenInk },
});
