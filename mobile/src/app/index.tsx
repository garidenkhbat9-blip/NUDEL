import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEquippedRunner } from '@/characters/equipped';
import {
  FeedEmpty, FeedItem, FeedLabel, HomeHeader, ProgressStrip, type Runner,
} from '@/components/home/home-cards';
import { useHomeStats } from '@/stats/use-home-stats';
import { useProfileStats } from '@/stats/use-profile-stats';
import { space, surface } from '@/theme/tokens';

/** The bottom bar's Start hexagon rises this far over the screen. */
const BAR_RISE = 30;
/** Home shows the recent run; the whole history lives on the profile. */
const FEED_LIMIT = 20;

/**
 * Home is an activity screen: who you are, how the week is going, then the
 * runs themselves. Every row is this phone's own recorded run — there is no
 * server and no other runners yet, so nothing here is borrowed or invented.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { stats } = useHomeStats();
  const { stats: profile, routes } = useProfileStats();
  const equipped = useEquippedRunner();
  const runner: Runner = { name: equipped.name ?? 'Та', portrait: equipped.portrait ?? null };
  const feed = profile.runs.slice(0, FEED_LIMIT);

  return <ScrollView
    style={styles.screen}
    contentContainerStyle={[styles.content, {
      paddingTop: insets.top + space.md,
      paddingBottom: space.lg + BAR_RISE,
      paddingLeft: insets.left + 20,
      paddingRight: insets.right + 20,
    }]}
    showsVerticalScrollIndicator={false}
  >
    <HomeHeader dateLabel={stats.dateLabel} runner={runner} />
    <ProgressStrip
      week={stats.week}
      goal={stats.goal}
      territoryTotal={stats.territoryTotal}
      territoryThisWeek={stats.territoryThisWeek}
    />
    <FeedLabel count={profile.runCount} />
    {feed.length === 0
      ? <FeedEmpty />
      : <View style={styles.feed}>
        {feed.map(run => <FeedItem key={run.id} run={run} route={routes.get(run.id)} runner={runner} />)}
      </View>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: surface.page },
  content: { gap: space.md },
  feed: { gap: space.sm + 4 },
});
