import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalCard, HomeHeader, LastRunRow, StatPair, TerritoryCard, WeekCard } from '@/components/home/home-cards';
import { useHomeStats } from '@/stats/use-home-stats';
import { palette } from '@/theme/tokens';

/** The bottom bar's Start hexagon rises this far over the screen. */
const BAR_RISE = 30;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { stats, route } = useHomeStats();

  return <ScrollView
    style={styles.screen}
    contentContainerStyle={[styles.content, {
      paddingTop: insets.top + 24,
      paddingBottom: 24 + BAR_RISE,
      paddingLeft: insets.left + 20,
      paddingRight: insets.right + 20,
    }]}
    showsVerticalScrollIndicator={false}
  >
    <HomeHeader dateLabel={stats.dateLabel} />
    <TerritoryCard total={stats.territoryTotal} thisWeek={stats.territoryThisWeek} />
    <WeekCard week={stats.week} />
    <StatPair streakDays={stats.streakDays} paceSecondsPerKm={stats.paceSecondsPerKm} />
    <GoalCard {...stats.goal} />
    <LastRunRow lastRun={stats.lastRun} route={route} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.pearl },
  content: { gap: 12 },
});
