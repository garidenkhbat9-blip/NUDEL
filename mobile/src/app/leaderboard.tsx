import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import { Icon } from '@/components/ui/icon';
import { BAR_RISE, Card, Display, Metric, RingAvatar, ScreenHeader, Segment } from '@/components/ui/stride';
import { useLeaderboard, type LeaderboardEntry, type LeaderboardPeriod } from '@/leaderboard/use-leaderboard';
import { stride, type } from '@/theme/tokens';

const periods: { id: LeaderboardPeriod; label: string; note: string }[] = [
  { id: 'week', label: 'Энэ 7 хоног', note: 'Даваа гарагаас хойш эзэлсэн нутгаар' },
  { id: 'all', label: 'Бүх цаг', note: 'Одоо эзэмшиж буй нутгаар' },
];
const initial = (name: string) => name.trim().slice(0, 1).toUpperCase() || '?';
const steps = [{ place: 2, height: 62, avatar: 64 }, { place: 1, height: 86, avatar: 80 }, { place: 3, height: 48, avatar: 64 }];

/** 2 · 1 · 3. A place nobody holds yet stays visibly empty. */
function Podium({ entries, portrait }: { entries: LeaderboardEntry[]; portrait: string | null }) {
  return <Card style={styles.podium}>
    {steps.map(({ place, height, avatar }) => {
      const entry = entries[place - 1];
      return <View key={place} style={styles.column} accessible accessibilityLabel={entry ? `${place}-р байр: ${entry.name}, ${entry.cells} нутаг` : `${place}-р байр: хоосон`}>
        {entry
          ? <RingAvatar portrait={entry.isMe ? portrait : null} initial={initial(entry.name)} size={avatar} />
          : <View style={[styles.vacant, { width: avatar, height: avatar, borderRadius: avatar / 2 }]}><Icon name="profile" size={26} color={stride.idle} /></View>}
        <Text style={[styles.podiumName, !entry && { color: stride.faint }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{entry?.name ?? 'Хоосон'}</Text>
        {entry && <Metric value={String(entry.cells)} unit="нутаг" size={16} center />}
        <View style={[styles.step, { height }, place === 1 && { borderTopColor: stride.blue }]}><Metric value={String(place)} size={22} color={entry ? stride.ink : stride.faint} /></View>
      </View>;
    })}
  </Card>;
}

function Row({ entry, rank, portrait }: { entry: LeaderboardEntry; rank: string; portrait: string | null }) {
  return <View style={[styles.row, entry.isMe && { backgroundColor: stride.blueWash }]} accessible accessibilityLabel={`${rank} ${entry.name}, ${entry.cells} нутаг`}>
    <View style={[styles.rank, entry.isMe && { backgroundColor: stride.blueDeep }]}><Text style={[styles.rankText, entry.isMe && { color: stride.card }]}>{rank}</Text></View>
    <RingAvatar portrait={entry.isMe ? portrait : null} initial={initial(entry.name)} size={44} ring={2} />
    <Text style={styles.rowName} numberOfLines={1}>{entry.name}</Text>
    <Metric value={String(entry.cells)} unit="нутаг" size={18} />
  </View>;
}

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const { entries, me } = useLeaderboard(period);
  const portrait = useEquippedRunner().portrait ?? null;
  const alone = entries.every(entry => entry.isMe);

  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.canvas }}
    contentContainerStyle={{
      gap: 14, paddingTop: insets.top + 6, paddingBottom: 32 + BAR_RISE,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }}
    showsVerticalScrollIndicator={false}
  >
    <ScreenHeader title="ТЭРГҮҮЛЭГЧИД" />
    <Segment items={periods} value={period} onChange={setPeriod} />
    <View style={styles.note}>
      <Icon name="calendar" size={16} color={stride.muted} />
      <Text style={styles.noteText}>{periods.find(item => item.id === period)!.note}</Text>
    </View>

    <Podium entries={alone ? [] : entries.slice(0, 3)} portrait={portrait} />

    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={styles.head}><Display size={20}>ЭРЭМБЭ</Display></View>
      {alone
        ? <>
          <Row entry={me} rank="—" portrait={portrait} />
          <Text style={styles.alone}>Одоогоор зөвхөн таны дүн энэ утсанд бий. Бусад гүйгчийн эрэмбэ удахгүй нэмэгдэнэ.</Text>
        </>
        : <>
          {entries.slice(3).map(entry => <Row key={`${entry.rank}-${entry.name}`} entry={entry} rank={String(entry.rank)} portrait={portrait} />)}
          {!entries.slice(3).some(entry => entry.isMe) && <Row entry={me} rank={String(me.rank)} portrait={portrait} />}
        </>}
    </Card>
  </ScrollView>;
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  noteText: { flexShrink: 1, fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 20, paddingBottom: 0, overflow: 'hidden' },
  column: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  vacant: { borderWidth: 2, borderStyle: 'dashed', borderColor: stride.idle, alignItems: 'center', justifyContent: 'center' },
  podiumName: { fontFamily: type.textBold, fontSize: 14, lineHeight: 19, color: stride.ink, maxWidth: '100%' },
  step: { alignSelf: 'stretch', marginTop: 4, borderTopLeftRadius: 14, borderTopRightRadius: 14, borderTopWidth: 3, borderTopColor: stride.idle, backgroundColor: stride.track, alignItems: 'center', justifyContent: 'center' },
  head: { padding: 16, paddingBottom: 8 },
  row: { minHeight: 68, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: stride.line },
  rank: { minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontFamily: type.metric, fontSize: 13, color: stride.muted },
  rowName: { flex: 1, fontFamily: type.textBold, fontSize: 15, lineHeight: 20, color: stride.ink },
  alone: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 19, color: stride.muted, padding: 16 },
});
