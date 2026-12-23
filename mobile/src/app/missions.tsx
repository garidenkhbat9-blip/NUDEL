import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionTitle } from '@/components/home/home-cards';
import { EventCard, eventsNow, MissionRow, missionsOf } from '@/components/progress/progress-cards';
import { BAR_RISE, ListCard, ScreenHeader } from '@/components/ui/stride';
import { useScreenActive } from '@/hooks/use-screen-active';
import { useNow } from '@/hooks/use-now';
import { useProgress } from '@/progress/store';
import { space, stride, type } from '@/theme/tokens';

/** Everything the admin has published to do: events first, open missions, then the ones already done. */
export default function MissionsScreen() {
  const insets = useSafeAreaInsets(), state = useProgress(), now = useNow(useScreenActive());
  const { open, done } = missionsOf(state, now), events = eventsNow(state, now);
  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.wash }}
    contentContainerStyle={{
      gap: space.md, paddingTop: insets.top + 6, paddingBottom: space.xl + BAR_RISE,
      paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md,
    }}
    showsVerticalScrollIndicator={false}
  >
    <ScreenHeader title="ДААЛГАВАР" />
    {events.map(event => <EventCard key={event.id} event={event} state={state} now={now} />)}
    {open.length > 0 && <ListCard>{open.map((mission, index) => <MissionRow key={mission.id} mission={mission} done={false} first={index === 0} />)}</ListCard>}
    {open.some(mission => mission.kind === 'visit') && <Text style={styles.note}>Очих цэгүүд гүйлтийн газрын зураг дээр шар тэмдгээр харагдана.</Text>}
    {!open.length && <Text style={styles.note}>{done.length ? 'Нээлттэй даалгавар алга. Шинэ нь гарахаар энд харагдана.' : 'Одоогоор даалгавар алга. Шинэ нь гарахаар энд харагдана.'}</Text>}
    {done.length > 0 && <SectionTitle>БИЕЛСЭН</SectionTitle>}
    {done.length > 0 && <ListCard>{done.map((mission, index) => <MissionRow key={mission.id} mission={mission} done first={index === 0} />)}</ListCard>}
  </ScrollView>;
}
const styles = StyleSheet.create({ note: { fontFamily: type.textRegular, fontSize: 14, lineHeight: 20, color: stride.muted, textAlign: 'center' } });
