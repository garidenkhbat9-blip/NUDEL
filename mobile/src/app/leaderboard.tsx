import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import { useLeaderboard, type LeaderboardEntry, type LeaderboardPeriod } from '@/leaderboard/use-leaderboard';
import { palette, type } from '@/theme/tokens';

/** The bottom bar's Start hexagon rises this far over the screen. */
const BAR_RISE = 30;
const ME_ROW = 64;

const periods: { id: LeaderboardPeriod; label: string; note: string }[] = [
  { id: 'week', label: 'Энэ долоо хоног', note: 'Энэ долоо хоногт шинээр эзэлсэн нутгаар · Даваа гарагт шинэчлэгдэнэ' },
  { id: 'all', label: 'Бүх цаг', note: 'Одоо эзэмшиж буй нутгаар' },
];

function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

const initial = (name: string) => name.trim().slice(0, 1).toUpperCase() || '?';

const podiumStyle = [
  { place: 1, height: 84, color: palette.gold, avatar: 72 },
  { place: 2, height: 64, color: palette.lavender, avatar: 64 },
  { place: 3, height: 48, color: palette.sage, avatar: 60 },
] as const;

/** Top three, ordered 2 · 1 · 3. Only shown once other players exist. */
function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  const order = [1, 0, 2].map(index => entries[index]).filter(Boolean);
  return <View style={styles.podium}>
    {order.map(entry => {
      const look = podiumStyle[entry.rank - 1] ?? podiumStyle[2];
      return <View key={`${entry.rank}-${entry.name}`} style={styles.podiumColumn} accessible
        accessibilityLabel={`${entry.rank}-р байр: ${entry.name}, ${entry.cells} нутаг`}>
        <View style={[styles.podiumAvatar, { width: look.avatar, height: look.avatar, borderRadius: look.avatar / 2 }]}>
          <Text style={styles.podiumInitial}>{initial(entry.name)}</Text>
        </View>
        <Text style={styles.podiumName} numberOfLines={1}>{entry.name}</Text>
        <View style={[styles.podiumStep, { height: look.height, backgroundColor: look.color }]}>
          <Text style={styles.podiumRank}>{entry.rank}</Text>
        </View>
      </View>;
    })}
  </View>;
}

function Row({ entry }: { entry: LeaderboardEntry }) {
  return <View style={styles.row} accessible accessibilityLabel={`${entry.rank}-р байр: ${entry.name}, ${entry.cells} нутаг`}>
    <Text style={styles.rowRank}>{entry.rank}</Text>
    <View style={styles.rowAvatar}><Text style={styles.rowInitial}>{initial(entry.name)}</Text></View>
    <Text style={styles.rowName} numberOfLines={1}>{entry.name}</Text>
    <Text style={styles.rowCells}>{entry.cells}</Text>
  </View>;
}

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const { entries, me } = useLeaderboard(period);
  const others = entries.filter(entry => !entry.isMe);
  const alone = others.length === 0;
  const note = periods.find(item => item.id === period)!.note;

  return <View style={styles.screen}>
    <ScrollView
      contentContainerStyle={[styles.content, {
        paddingTop: insets.top + 24, paddingBottom: ME_ROW + BAR_RISE + 32,
        paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
      }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Чансаа</Text>
        <View style={styles.city} accessible accessibilityLabel="Бүс: Улаанбаатар">
          <Text style={styles.cityText}>Улаанбаатар ▾</Text>
        </View>
      </View>

      <View style={styles.segment} accessibilityRole="tablist">
        {periods.map(item => {
          const selected = item.id === period;
          return <Pressable key={item.id} onPress={() => setPeriod(item.id)} accessibilityRole="tab"
            accessibilityState={{ selected }} style={[styles.segmentItem, selected && styles.segmentSelected]}>
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]} numberOfLines={1}>{item.label}</Text>
          </Pressable>;
        })}
      </View>
      <Text style={styles.note}>{note}</Text>

      {alone
        ? <View style={styles.soon}>
          <Svg width={96} height={64} accessible={false}>
            <Polygon points={hexPoints(24, 22, 14)} fill={palette.mist} />
            <Polygon points={hexPoints(48, 22, 14)} fill={palette.mint} />
            <Polygon points={hexPoints(72, 22, 14)} fill={palette.mist} />
            <Polygon points={hexPoints(36, 43, 14)} fill={palette.mist} />
            <Polygon points={hexPoints(60, 43, 14)} fill={palette.gold} />
          </Svg>
          <Text style={styles.soonText}>Бусад тоглогчдын чансаа удахгүй нэмэгдэнэ</Text>
        </View>
        : <>
          <Podium entries={entries.slice(0, 3)} />
          {entries.slice(3).map(entry => <Row key={`${entry.rank}-${entry.name}`} entry={entry} />)}
        </>}
    </ScrollView>

    <View style={[styles.me, { left: insets.left + 20, right: insets.right + 20 }]} accessible
      accessibilityLabel={alone ? `Та: ${me.cells} нутаг` : `Та ${me.rank}-р байр, ${me.cells} нутаг`}>
      <Text style={styles.meRank}>{alone ? '—' : me.rank}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.meName}>Та</Text>
        {alone && <Text style={styles.meHint} numberOfLines={2}>Чансаанд оролцохын тулд гүйгээд нутаг эзэл</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.meCells}>{me.cells}</Text>
        <Text style={styles.meUnit}>нутаг</Text>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.pearl },
  content: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontFamily: type.textBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: palette.ink },
  city: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, justifyContent: 'center' },
  cityText: { fontFamily: type.textMedium, fontSize: 13, color: palette.ink },

  segment: { height: 44, borderRadius: 22, backgroundColor: palette.mist, padding: 4, flexDirection: 'row' },
  segmentItem: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: palette.ink },
  segmentText: { fontFamily: type.textMedium, fontSize: 14, color: palette.muted },
  segmentTextSelected: { fontFamily: type.textSemibold, color: palette.pearl },
  note: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 17, color: palette.muted },

  soon: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  soonText: { fontFamily: type.textMedium, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 260 },

  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 8 },
  podiumColumn: { flex: 1, alignItems: 'center', gap: 6 },
  podiumAvatar: { backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  podiumInitial: { fontFamily: type.textBold, fontSize: 24, color: palette.ink },
  podiumName: { fontFamily: type.textSemibold, fontSize: 13, color: palette.ink, maxWidth: '100%' },
  podiumStep: { alignSelf: 'stretch', borderTopLeftRadius: 16, borderTopRightRadius: 16, alignItems: 'center', paddingTop: 8 },
  podiumRank: { fontFamily: type.number, fontSize: 22, color: palette.ink },

  row: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowRank: { width: 28, fontFamily: type.number, fontSize: 15, color: palette.muted, textAlign: 'center' },
  rowAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  rowInitial: { fontFamily: type.textBold, fontSize: 15, color: palette.ink },
  rowName: { flex: 1, fontFamily: type.textSemibold, fontSize: 15, color: palette.ink },
  rowCells: { fontFamily: type.number, fontSize: 15, color: palette.ink },

  me: {
    position: 'absolute', bottom: BAR_RISE + 8, height: ME_ROW, borderRadius: 22, backgroundColor: palette.midnight,
    paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  meRank: { fontFamily: type.number, fontSize: 20, color: palette.mint, minWidth: 24, textAlign: 'center' },
  meName: { fontFamily: type.textBold, fontSize: 15, lineHeight: 20, color: palette.pearl },
  meHint: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 16, color: palette.nightMuted },
  meCells: { fontFamily: type.number, fontSize: 20, lineHeight: 24, color: palette.pearl },
  meUnit: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 14, color: palette.nightMuted },
});
