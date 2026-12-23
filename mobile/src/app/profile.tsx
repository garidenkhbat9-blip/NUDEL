import { router } from 'expo-router';
import { Image } from 'expo-image';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import { figures } from '@/characters/figures';
import { RunRow, SectionTitle } from '@/components/home/home-cards';
import { Icon, type IconName } from '@/components/ui/icon';
import { BAR_RISE, Button, Card, Display, HexField, LargeTitle, ListCard, Metric, RoundButton } from '@/components/ui/stride';
import type { Badge } from '@/stats/badges';
import { formatDistance, formatPace, WEEKDAY_SHORT } from '@/stats/home-stats';
import { badgeProgress, buildTrends } from '@/stats/trend-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { useCloudSyncLabel } from '@/sync/use-cloud-sync';
import { elevation, radii, space, stride, type } from '@/theme/tokens';

const badgeIcons: Record<Badge['id'], IconName> = {
  'first-run': 'medal', 'fifty-km': 'route', 'seven-day-streak': 'flame', 'hundred-cells': 'flag',
};

function Total({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <View style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
    <Metric value={value} unit={unit} size={24} />
    <Text style={styles.small} numberOfLines={1}>{label}</Text>
  </View>;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { saved, name } = useEquippedRunner();
  const { stats, routes, now } = useProfileStats();
  const trends = buildTrends(stats.runs, now), { calendar } = trends;
  const figure = saved ? figures[`${saved.selection.characterId}-${saved.selection.outfitId}`] : undefined;
  const total = formatDistance(stats.totalMeters), longest = formatDistance(stats.longestMeters);
  const earned = stats.badges.filter(badge => badge.earned).length;
  const cloud = useCloudSyncLabel();

  function share() {
    void Share.share({ message: `NUDEL: нийт ${total.value} ${total.unit}, ${stats.runCount} гүйлт, ${stats.territoryTotal} нутаг` }).catch(() => undefined);
  }

  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.wash }}
    contentContainerStyle={{
      gap: space.md, paddingTop: insets.top + space.sm, paddingBottom: space.xl + BAR_RISE,
      paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md,
    }}
    showsVerticalScrollIndicator={false}
  >
    <LargeTitle title="ПРОФАЙЛ" right={stats.runCount > 0 && <RoundButton icon="share" label="Амжилтаа хуваалцах" onPress={share} style={{ marginRight: -12 }} />} />

    <View style={[styles.lead, elevation.high]}>
      <View style={styles.who}>
        <View style={styles.whoClip}><HexField /></View>
        <View style={styles.whoText}>
          <View>
            <Display size={30} style={{ color: stride.onBlue, lineHeight: 38 }}>{(name ?? 'Зочин гүйгч').toUpperCase()}</Display>
            <Text style={styles.since} maxFontSizeMultiplier={1.2}>{stats.since}</Text>
          </View>
          <Button label={saved ? 'Дүр солих' : 'Дүр сонгох'} tone="white" onPress={() => router.navigate('/runner')} style={styles.change} />
        </View>
        {figure
          ? <Image source={figure} contentFit="contain" contentPosition="bottom" style={styles.figure} accessible={false} />
          : <View style={[styles.figure, styles.nobody]}><Icon name="profile" size={64} color={stride.halo} /></View>}
      </View>
      <View style={styles.totals}>
        <Total label="Нийт зай" value={total.value} unit={total.unit} />
        <Total label="Гүйлт" value={String(stats.runCount)} />
        <Total label="Нутаг" value={String(stats.territoryTotal)} />
      </View>
    </View>

    <Card style={styles.streak}>
      <View style={{ gap: 2 }}>
        <Text style={styles.heading}>Цуврал</Text>
        <View style={styles.flame}><Metric value={String(trends.streakDays)} size={40} /><Icon name="flame" size={26} color={trends.streakDays ? stride.blue : stride.idle} /></View>
        <Text style={styles.small}>өдөр дараалан</Text>
        <Text style={[styles.small, { marginTop: 'auto' }]}>Хамгийн урт: {stats.longestStreakDays}</Text>
      </View>
      <View style={styles.calendar} accessible accessibilityLabel={`${calendar.title}: ${calendar.active} өдөр гүйсэн`}>
        {WEEKDAY_SHORT.map(day => <View key={day} style={styles.cell}><Text style={styles.weekday} maxFontSizeMultiplier={1}>{day}</Text></View>)}
        {Array.from({ length: calendar.offset }, (_, index) => <View key={`before-${index}`} style={styles.cell} />)}
        {calendar.days.map(day => <View key={day.day} style={styles.cell}>
          <View style={[styles.day, day.ran && { backgroundColor: stride.blue }, day.today && !day.ran && styles.today]}>
            <Text style={[styles.dayText, day.future && { color: stride.idle }, day.ran && { color: stride.onBlue }]} maxFontSizeMultiplier={1}>{day.day}</Text>
          </View>
        </View>)}
      </View>
    </Card>

    <View style={styles.sectionRow}><SectionTitle>АМЖИЛТ</SectionTitle><Text style={styles.count}>{earned}/{stats.badges.length}</Text></View>
    <ListCard>
      {stats.badges.map((badge, index) => {
        const progress = badgeProgress(badge.id, stats);
        return <View key={badge.id} style={styles.badge} accessible accessibilityLabel={`${badge.label}: ${badge.earned ? 'авсан' : progress.label}`}>
          <View style={[styles.mark, { backgroundColor: badge.earned ? stride.blue : stride.track }]}>
            <Icon name={badgeIcons[badge.id]} size={22} color={badge.earned ? stride.onBlue : stride.faint} />
          </View>
          <View style={[styles.badgeBody, index > 0 && styles.line]}>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text style={styles.heading} numberOfLines={1} maxFontSizeMultiplier={1.2}>{badge.label}</Text>
              {!badge.earned && <View style={styles.track}><View style={[styles.fill, { width: `${progress.done * 100}%` }]} /></View>}
            </View>
            {badge.earned ? <Icon name="check" size={20} color={stride.blue} /> : <Text style={styles.small}>{progress.label}</Text>}
          </View>
        </View>;
      })}
    </ListCard>

    <SectionTitle>ДЭЭД ҮЗҮҮЛЭЛТ</SectionTitle>
    <Card style={{ flexDirection: 'row', gap: space.md }}>
      <Total label="Хамгийн урт гүйлт" value={stats.longestMeters >= 1 ? longest.value : '—'} unit={stats.longestMeters >= 1 ? longest.unit : undefined} />
      <View style={styles.rule} />
      <Total label={trends.bestPace ? 'Хамгийн хурдан' : 'Хурд (1 км-ээс)'} value={formatPace(trends.bestPace)} unit={trends.bestPace ? '/км' : undefined} />
    </Card>

    <View style={styles.sectionRow}><SectionTitle>БҮХ ГҮЙЛТ</SectionTitle><Text style={styles.count}>{stats.runCount}</Text></View>
    {stats.runs.length
      ? <ListCard>{stats.runs.map((run, index) => <RunRow key={run.id} run={run} route={routes.get(run.id)} first={index === 0} />)}</ListCard>
      : <Text style={styles.small}>Гүйлт хийгдээгүй байна. Эхний гүйлтээ хийж нутгаа эзэлээрэй.</Text>}
    {cloud && <Text style={[styles.small, { textAlign: 'center' }]} maxFontSizeMultiplier={1.3}>{cloud}</Text>}
  </ScrollView>;
}

const DAY = 24;
const styles = StyleSheet.create({
  small: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  heading: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: stride.ink },
  count: { fontFamily: type.metric, fontSize: 15, lineHeight: 20, color: stride.muted },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  rule: { width: 1, backgroundColor: stride.line },

  lead: { borderRadius: radii.lg, backgroundColor: stride.card },
  who: { flexDirection: 'row', minHeight: 176, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, backgroundColor: stride.blue, paddingLeft: space.md },
  whoClip: { ...StyleSheet.absoluteFill, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, overflow: 'hidden' },
  whoText: { flex: 1.3, minWidth: 0, justifyContent: 'space-between', paddingVertical: space.md, gap: space.md },
  since: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.onBlue },
  change: { alignSelf: 'flex-start', minHeight: 48 },
  figure: { flex: 1, minWidth: 0, marginTop: 12, marginRight: 12 },
  nobody: { alignItems: 'center', justifyContent: 'center' },
  totals: { flexDirection: 'row', gap: 12, padding: space.md },

  streak: { flexDirection: 'row', gap: space.md },
  flame: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  calendar: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 3 },
  cell: { width: '14.28%', alignItems: 'center' },
  weekday: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 16, color: stride.muted },
  day: { width: DAY, height: DAY, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 15, color: stride.muted, fontVariant: ['tabular-nums'] },
  today: { borderWidth: 1.5, borderColor: stride.blue },

  badge: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: space.md },
  badgeBody: { flex: 1, minWidth: 0, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.md },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: stride.idle },
  mark: { width: 44, height: 44, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: radii.pill, backgroundColor: stride.track, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radii.pill, backgroundColor: stride.blue },
});
