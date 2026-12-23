import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import {
  FeedEmpty, HomeHeader, LastRunCard, RunBanner, RunRow, TerritoryCard, TrendCards, WeekCard, type Runner,
} from '@/components/home/home-cards';
import { BAR_RISE, Card } from '@/components/ui/stride';
import { buildTrends, greeting } from '@/stats/trend-stats';
import { useHomeStats } from '@/stats/use-home-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { stride } from '@/theme/tokens';

/** Home shows the recent runs; the whole history lives on the profile. */
const FEED_LIMIT = 6;

/**
 * Every number here comes from this phone's own recorded runs — there are no
 * friends, coins or club results yet, so nothing is borrowed or invented.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { stats } = useHomeStats();
  const { stats: profile, routes, now } = useProfileStats();
  const equipped = useEquippedRunner();
  const runner: Runner = { name: equipped.name ?? 'Гүйгч', portrait: equipped.portrait ?? null };
  const [last, ...earlier] = profile.runs.slice(0, FEED_LIMIT);

  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.canvas }}
    contentContainerStyle={{
      gap: 14, paddingTop: insets.top + 10, paddingBottom: 32 + BAR_RISE,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }}
    showsVerticalScrollIndicator={false}
  >
    <HomeHeader hello={greeting(now)} dateLabel={stats.dateLabel} runner={runner} />
    <WeekCard week={stats.week} goal={stats.goal} />
    <RunBanner />
    <TrendCards trends={buildTrends(profile.runs, now)} pace={stats.paceSecondsPerKm} />
    <TerritoryCard total={stats.territoryTotal} fresh={stats.territoryThisWeek} />
    {last ? <LastRunCard run={last} route={routes.get(last.id)} /> : <FeedEmpty />}
    {earlier.length > 0 && <Card style={{ padding: 0, overflow: 'hidden' }}>
      {earlier.map((run, index) => <RunRow key={run.id} run={run} route={routes.get(run.id)} first={index === 0} />)}
    </Card>}
  </ScrollView>;
}
