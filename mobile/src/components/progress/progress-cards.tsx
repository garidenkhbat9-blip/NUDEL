import { router } from 'expo-router';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { figures } from '@/characters/figures';
import { Icon, type IconName } from '@/components/ui/icon';
import { Card, Chip, Press } from '@/components/ui/stride';
import { outfitOf, runnerInfo, type GameEvent, type Mission, type Reward } from '@/progress/content';
import { eventKm, isLive, isOpen, nextRunner } from '@/progress/progress';
import type { ProgressState } from '@/progress/store';
import { radii, space, stride, type } from '@/theme/tokens';

const UB_OFFSET_MS = 8 * 3_600_000, DAY_MS = 86_400_000;
/** 3.24 → "3.2", 5 → "5" */
export const kmText = (km: number) => String(Math.floor(km * 10 + 1e-6) / 10);
const dateText = (ms: number) => { const date = new Date(ms + UB_OFFSET_MS); return `${date.getUTCMonth() + 1}/${date.getUTCDate()} ${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`; };
function leftText(ms: number) {
  const hours = Math.max(1, Math.ceil(ms / 3_600_000));
  return ms > 2 * DAY_MS ? `${Math.ceil(ms / DAY_MS)} өдөр үлдлээ` : `${hours} цаг үлдлээ`;
}
const rewardText = (reward: Reward) => { const runner = reward && runnerInfo(reward.runner); return runner ? `Шагнал: ${runner.name}, ${runner.looks[reward.look]}` : null; };
const goalText = (mission: Mission) => mission.kind === 'distance' ? `Нэг гүйлтээр ${kmText(mission.target)} км`
  : mission.kind === 'territory' ? `Нэг гүйлтээр ${mission.target} шинэ нутаг`
    : mission.points.length === 1 ? 'Газрын зураг дээрх цэгт хүр' : `Нэг гүйлтээр ${mission.points.length} цэгт хүр${mission.ordered ? ', дарааллаар нь' : ''}`;

export function Bar({ done }: { done: number }) {
  return <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(done * 100)}%` }]} /></View>;
}

/** Who opens next and how far it is. */
export function NextRunnerCard({ state }: { state: ProgressState }) {
  const next = nextRunner(state.content, state.progress, state.km);
  if (!state.ready || !next) return null;
  const left = Math.ceil(next.left * 10) / 10;
  return <Press accessibilityRole="button" accessibilityLabel={`Дараагийн дүр ${next.runner.name}, ${left} км үлдлээ. Дүрүүдийг үзэх`} onPress={() => router.navigate('/runner')}>
    <Card level="mid" style={styles.row}>
      <View style={styles.portrait}><Image source={figures[`${next.runner.id}-${outfitOf(0)}`]} contentFit="contain" style={{ flex: 1, opacity: 0.85 }} accessible={false} />
        <View style={styles.lock}><Icon name="lock" size={13} color={stride.card} /></View></View>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text style={styles.small}>Дараагийн дүр</Text>
        <Text style={styles.title} numberOfLines={1}>{next.runner.name}</Text>
        <Bar done={next.done} />
        <Text style={styles.small}>{left > 0 ? `${left} км гүйвэл нээгдэнэ` : 'Нээгдэхэд бэлэн'}</Text>
      </View>
    </Card>
  </Press>;
}

/** The event running now, or the next one within a week. */
export function EventCard({ event, state, now }: { event: GameEvent; state: ProgressState; now: number }) {
  const live = isLive(event, now), run = eventKm(event, state.runs), won = !!state.progress.events[event.id];
  return <Card level="mid" style={{ gap: space.sm }}>
    <View style={styles.between}>
      <Chip icon="calendar" label={live ? 'ЭВЕНТ ЯВАГДАЖ БАЙНА' : 'УДАХГҮЙ'} tone={live ? 'solid' : 'blue'} style={{ flexShrink: 1 }} />
      <Text style={styles.small}>{live ? leftText(event.endsAt - now) : dateText(event.startsAt)}</Text>
    </View>
    <Text style={styles.title}>{event.name}</Text>
    {!!event.description && <Text style={styles.body}>{event.description}</Text>}
    {event.kmBonus > 1 && <Text style={styles.strong}>Дүр нээхэд км ×{event.kmBonus} тооцогдоно</Text>}
    {event.goalKm > 0 && <>
      <Bar done={won ? 1 : Math.min(1, run / event.goalKm)} />
      <Text style={styles.small}>{won ? 'Зорилго биеллээ' : `${kmText(run)} / ${kmText(event.goalKm)} км`}{event.reward ? ` · ${rewardText(event.reward)}` : ''}</Text>
    </>}
  </Card>;
}

const icons: Record<Mission['kind'], IconName> = { visit: 'gps', distance: 'route', territory: 'flag' };
export function MissionRow({ mission, done, first }: { mission: Mission; done: boolean; first: boolean }) {
  const reward = rewardText(mission.reward);
  return <View style={styles.mission} accessible accessibilityLabel={`${mission.name}. ${goalText(mission)}. ${done ? 'Биелсэн' : 'Биелээгүй'}${reward ? `. ${reward}` : ''}`}>
    <View style={[styles.mark, done && { backgroundColor: stride.blue }]}><Icon name={done ? 'check' : icons[mission.kind]} size={22} color={done ? stride.onBlue : stride.blueDeep} /></View>
    <View style={[styles.missionBody, !first && styles.line]}>
      <Text style={styles.heading}>{mission.name}</Text>
      <Text style={styles.small}>{done ? 'Биелсэн' : goalText(mission)}</Text>
      {!!mission.description && !done && <Text style={styles.small}>{mission.description}</Text>}
      {!!reward && <Text style={[styles.small, { color: stride.blueDeep }]}>{reward}</Text>}
    </View>
  </View>;
}

export function missionsOf({ content, progress }: ProgressState, now: number) {
  return {
    open: content.missions.filter(mission => !progress.missions[mission.id] && isOpen(mission, content, now)),
    done: content.missions.filter(mission => progress.missions[mission.id]),
  };
}
export const eventsNow = ({ content }: ProgressState, now: number) => content.events
  .filter(event => event.endsAt > now && event.startsAt < now + 7 * DAY_MS).sort((a, b) => a.startsAt - b.startsAt);

/** Home's way into the missions; absent while there are none. */
export function MissionsCard({ state, now }: { state: ProgressState; now: number }) {
  const { open, done } = missionsOf(state, now);
  if (!open.length && !done.length) return null;
  return <Press accessibilityRole="button" accessibilityLabel={`Даалгавар: ${open.length} нээлттэй, ${done.length} биелсэн`} onPress={() => router.navigate('/missions')}>
    <Card style={styles.row}>
      <View style={styles.mark}><Icon name={open[0] ? icons[open[0].kind] : 'check'} size={22} color={stride.blueDeep} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.heading} numberOfLines={1}>{open[0]?.name ?? 'Бүх даалгавар биеллээ'}</Text>
        <Text style={styles.small} numberOfLines={1}>{open[0] ? goalText(open[0]) : `${done.length} даалгавар`}</Text>
      </View>
      {open.length > 1 && <Text style={styles.small}>+{open.length - 1}</Text>}
      <Icon name="chevron" size={18} color={stride.faint} />
    </Card>
  </Press>;
}

const styles = StyleSheet.create({
  small: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  body: { fontFamily: type.textRegular, fontSize: 14, lineHeight: 20, color: stride.muted },
  strong: { fontFamily: type.textSemibold, fontSize: 14, lineHeight: 20, color: stride.blueDeep },
  heading: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: stride.ink },
  title: { fontFamily: type.textBold, fontSize: 17, lineHeight: 23, color: stride.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  portrait: { width: 72, height: 88, borderRadius: radii.sm, backgroundColor: stride.blueWash, overflow: 'hidden', padding: 4 },
  lock: { position: 'absolute', right: 6, bottom: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: stride.ink, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radii.pill, backgroundColor: stride.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill, backgroundColor: stride.blue },
  mark: { width: 48, height: 48, borderRadius: radii.sm, backgroundColor: stride.blueWash, alignItems: 'center', justifyContent: 'center' },
  mission: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: space.md },
  missionBody: { flex: 1, minWidth: 0, minHeight: 72, justifyContent: 'center', paddingVertical: 12, paddingRight: space.md, gap: 2 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: stride.idle },
});
