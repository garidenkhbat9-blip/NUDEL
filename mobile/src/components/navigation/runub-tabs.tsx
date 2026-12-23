import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { StatusBar } from 'expo-status-bar';
import { NudelTabBar } from './nudel-tab-bar';
import { useTabBarHidden } from './tab-bar-visibility';
import { stride } from '@/theme/tokens';

export default function RunubTabs() {
  const barHidden = useTabBarHidden();
  return <Tabs style={{ flex: 1, backgroundColor: stride.canvas }}>
    <StatusBar style="dark" />
    <TabSlot detachInactiveScreens style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} />
    <TabList style={{ display: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TabTrigger name="home" href="/" />
      <TabTrigger name="runner" href="/runner" />
      <TabTrigger name="run" href="/run" />
      <TabTrigger name="leaderboard" href="/leaderboard" />
      <TabTrigger name="profile" href="/profile" />
      <TabTrigger name="social" href="/social" />
    </TabList>
    {!barHidden && <NudelTabBar />}
  </Tabs>;
}
