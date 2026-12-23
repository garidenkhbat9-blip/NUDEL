import { router } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import { RunRow } from '@/components/home/home-cards';
import { Icon, type IconName } from '@/components/ui/icon';
import { BAR_RISE, Button, Card, Display, Metric, RingAvatar, RoundButton, ScreenHeader } from '@/components/ui/stride';
import type { Badge } from '@/stats/badges';
import { formatKm, formatPace } from '@/stats/home-stats';
import { buildTrends } from '@/stats/trend-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { useCloudSyncLabel } from '@/sync/use-cloud-sync';
import { stride, type } from '@/theme/tokens';

const badgeIcons: Record<Badge['id'], IconName> = {
  'first-run': 'medal', 'fifty-km': 'route', 'seven-day-streak': 'flame', 'hundred-cells': 'flag',
};

function Total({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <View style={{ flex: 1, minWidth: 0, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
    <Metric value={value} unit={unit} size={20} />
    <Text style={styles.small} numberOfLines={1}>{label}</Text>
  </View>;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const equipped = useEquippedRunner();
  const { stats, routes, now } = useProfileStats();
  const trends = buildTrends(stats.runs, now);
  const { calendar } = trends;
  const earned = stats.badges.filter(badge => badge.earned).length;
  const cloud = useCloudSyncLabel();

  function share() {
    void Share.share({ message: `NUDEL: нийт ${formatKm(stats.totalMeters)} км, ${stats.runCount} гүйлт, ${stats.territoryTotal} нутаг` }).catch(() => undefined);
  }

  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.canvas }}
    contentContainerStyle={{
      gap: 14, paddingTop: insets.top + 6, paddingBottom: 32 + BAR_RISE,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }}
    showsVerticalScrollIndicator={false}
  >
    <ScreenHeader title="ПРОФАЙЛ" />

    <View style={styles.who}>
      <RingAvatar portrait={equipped.portrait ?? null} size={96} ring={4} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Display size={30} style={{ lineHeight: 38 }}>{(equipped.name ?? 'Зочин гүйгч').toUpperCase()}</Display>
        <Text style={styles.small} maxFontSizeMultiplier={1.2}>{stats.since}</Text>
        <View style={styles.actions}>
          <Button label="Дүр солих" icon="swap" tone="outline" onPress={() => router.navigate('/runner')} style={styles.change} />
          {stats.runCount > 0 && <RoundButton icon="share" label="Амжилтаа хуваалцах" onPress={share} style={styles.share} />}
        </View>
      </View>
    </View>

    <Card style={{ gap: 14 }}>
      <View style={styles.cardHead}><Icon name="trophy" size={20} /><Display size={20}>НИЙТ ҮЗҮҮЛЭЛТ</Display></View>
      <View style={styles.totals}>
        <Total label="Нийт зай" value={formatKm(stats.totalMeters)} unit="км" />
        <View style={styles.rule} />
        <Total label="Гүйлт" value={String(stats.runCount)} />
        <View style={styles.rule} />
        <Total label="Нутаг" value={String(stats.territoryTotal)} />
      </View>
    </Card>

    <Card style={{ gap: 12 }}>
      <View style={styles.between}>
        <Display size={20}>ТЭМДЭГ, АМЖИЛТ</Display>
        <Text style={styles.count}>{earned}/{stats.badges.length}</Text>
      </View>
      <View style={styles.badges}>
        {stats.badges.map(badge => <View key={badge.id} style={[styles.badge, badge.earned && styles.badgeOn]} accessible
          accessibilityLabel={`${badge.label}: ${badge.earned ? 'авсан' : 'аваагүй'}`}>
          <Icon name={badge.earned ? badgeIcons[badge.id] : 'lock'} size={18} color={badge.earned ? stride.blueDeep : stride.faint} />
          <Text style={[styles.badgeText, !badge.earned && { color: stride.faint }]} numberOfLines={2} maxFontSizeMultiplier={1.1}>{badge.label}</Text>
        </View>)}
      </View>
    </Card>

    <Card style={{ gap: 14 }}>
      <View style={styles.between}>
        <Display size={20}>ИДЭВХИЙН ЦУВРАЛ</Display>
        <Text style={styles.small}>Хамгийн урт {stats.longestStreakDays} өдөр</Text>
      </View>
      <View style={styles.streak}>
        <View style={{ gap: 2 }}>
          <View style={styles.cardHead}><Metric value={String(trends.streakDays)} size={34} /><Icon name="flame" size={24} color={trends.streakDays ? stride.blue : stride.idle} /></View>
          <Text style={styles.small}>өдөр дараалан</Text>
        </View>
        <View style={{ flex: 1, gap: 8 }} accessible accessibilityLabel={`${calendar.title}: ${calendar.active} өдөр гүйсэн`}>
          <Text style={styles.month}>{calendar.title}</Text>
          <View style={styles.dots}>
            {calendar.days.map(day => <View key={day.day} style={[styles.dot, day.future && { backgroundColor: stride.wash },
              day.ran && { backgroundColor: day.day % 2 ? stride.mint : stride.blue }, day.today && styles.dotToday]} />)}
          </View>
        </View>
      </View>
    </Card>

    <Card style={{ gap: 12 }}>
      <Display size={20}>ХУВИЙН ДЭЭД АМЖИЛТ</Display>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={styles.best}>
          <Text style={styles.bestLabel} numberOfLines={1}>Хамгийн урт</Text>
          <Metric value={stats.longestMeters > 0 ? formatKm(stats.longestMeters) : '—'} unit={stats.longestMeters > 0 ? 'км' : undefined} size={22} />
        </View>
        <View style={styles.best}>
          <Text style={styles.bestLabel} numberOfLines={1}>Хамгийн хурдан</Text>
          <Metric value={formatPace(trends.bestPace)} unit={trends.bestPace ? '/км' : undefined} size={22} />
        </View>
      </View>
    </Card>

    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={[styles.between, { padding: 16, paddingBottom: 8 }]}>
        <Display size={20}>БҮХ ГҮЙЛТ</Display>
        <Text style={styles.count}>{stats.runCount}</Text>
      </View>
      {stats.runs.length
        ? stats.runs.map((run, index) => <RunRow key={run.id} run={run} route={routes.get(run.id)} first={index === 0} />)
        : <Text style={[styles.small, { padding: 16, paddingTop: 0 }]}>Гүйлт хийгдээгүй байна. Эхний гүйлтээ хийж нутгаа эзэлээрэй.</Text>}
    </Card>
    {cloud && <Text style={[styles.small, { textAlign: 'center' }]} maxFontSizeMultiplier={1.3}>{cloud}</Text>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  small: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  change: { minHeight: 48, borderRadius: 24, paddingHorizontal: 16 },
  share: { backgroundColor: stride.card, borderWidth: 1, borderColor: stride.line },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  count: { fontFamily: type.metric, fontSize: 14, color: stride.muted },
  totals: { flexDirection: 'row', gap: 12 },
  rule: { width: 1, backgroundColor: stride.line },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { flexBasis: '46%', flexGrow: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: stride.line, backgroundColor: stride.canvas, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  badgeOn: { backgroundColor: stride.blueWash, borderColor: stride.halo },
  badgeText: { flexShrink: 1, fontFamily: type.textSemibold, fontSize: 12, lineHeight: 16, color: stride.ink },
  streak: { flexDirection: 'row', gap: 20 },
  month: { fontFamily: type.textBold, fontSize: 13, lineHeight: 18, color: stride.ink },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dot: { width: 13, height: 13, borderRadius: 5, backgroundColor: stride.line },
  dotToday: { borderWidth: 2, borderColor: stride.ink },
  best: { flex: 1, minWidth: 0, borderRadius: 16, borderWidth: 1, borderColor: stride.line, backgroundColor: stride.wash, padding: 12, gap: 4 },
  bestLabel: { fontFamily: type.textSemibold, fontSize: 13, lineHeight: 18, color: stride.muted },
});
