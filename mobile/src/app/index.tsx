import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import {
  HomeHeader, LastRunCard, RunHero, RunRow, SectionTitle, TerritoryCard, TrendCard, WeekCard, type Runner,
} from '@/components/home/home-cards';
import { EventCard, eventsNow, MissionsCard, NextRunnerCard } from '@/components/progress/progress-cards';
import { useProgress } from '@/progress/store';
import { BAR_RISE, ListCard } from '@/components/ui/stride';
import { buildTrends, greeting } from '@/stats/trend-stats';
import { useHomeStats } from '@/stats/use-home-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { space, stride } from '@/theme/tokens';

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
  const { saved, name, portrait } = useEquippedRunner();
  const runner: Runner = {
    name: name ?? null, portrait: portrait ?? null,
    figure: saved ? `${saved.selection.characterId}-${saved.selection.outfitId}` : null,
  };
  const progress = useProgress(), [event] = eventsNow(progress, now);
  const [last, ...earlier] = profile.runs.slice(0, FEED_LIMIT);

  return <ScrollView
    style={{ flex: 1, backgroundColor: stride.wash }}
    contentContainerStyle={{
      gap: space.md, paddingTop: insets.top + space.sm, paddingBottom: space.xl + BAR_RISE,
      paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md,
    }}
    showsVerticalScrollIndicator={false}
  >
    <HomeHeader hello={greeting(now)} dateLabel={stats.dateLabel} runner={runner} />
    <RunHero goal={stats.goal} runner={runner} />
    {event && <EventCard event={event} state={progress} now={now} />}
    <NextRunnerCard state={progress} />
    <MissionsCard state={progress} now={now} />
    <WeekCard week={stats.week} />
    <TrendCard trends={buildTrends(profile.runs, now)} />
    <TerritoryCard total={stats.territoryTotal} fresh={stats.territoryThisWeek} />
    {last && <SectionTitle>СҮҮЛИЙН ГҮЙЛТ</SectionTitle>}
    {last && <LastRunCard run={last} route={routes.get(last.id)} />}
    {earlier.length > 0 && <ListCard>
      {earlier.map((run, index) => <RunRow key={run.id} run={run} route={routes.get(run.id)} first={index === 0} />)}
    </ListCard>}
  </ScrollView>;
}
