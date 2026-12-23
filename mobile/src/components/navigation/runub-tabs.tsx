import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { StatusBar } from 'expo-status-bar';
import { UnlockCelebration } from '@/components/progress/unlock-celebration';
import { NudelTabBar } from './nudel-tab-bar';
import { useTabBarHidden } from './tab-bar-visibility';
import { isDark, stride } from '@/theme/tokens';

export default function RunubTabs() {
  const barHidden = useTabBarHidden();
  return <Tabs style={{ flex: 1, backgroundColor: stride.canvas }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <TabSlot detachInactiveScreens style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} />
    <TabList style={{ display: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TabTrigger name="home" href="/" />
      <TabTrigger name="runner" href="/runner" />
      <TabTrigger name="run" href="/run" />
      <TabTrigger name="leaderboard" href="/leaderboard" />
      <TabTrigger name="profile" href="/profile" />
      <TabTrigger name="social" href="/social" />
      <TabTrigger name="missions" href="/missions" />
    </TabList>
    {!barHidden && <NudelTabBar />}
    {/* Never over a run being recorded: the bar is hidden then. */}
    {!barHidden && <UnlockCelebration />}
  </Tabs>;
}
