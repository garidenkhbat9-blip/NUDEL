import { usePathname } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { StatusBar } from 'expo-status-bar';
import { NudelTabBar } from './nudel-tab-bar';
import { useTabBarHidden } from './tab-bar-visibility';
import { palette } from '@/theme/tokens';

export default function RunubTabs() {
  const pathname = usePathname();
  const barHidden = useTabBarHidden();
  const dark = pathname === '/run';
  const surface = dark ? palette.midnight : palette.pearl;
  return <Tabs style={{ flex: 1, backgroundColor: surface }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <TabSlot detachInactiveScreens style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} />
    <TabList style={{ display: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TabTrigger name="home" href="/" />
      <TabTrigger name="runner" href="/runner" />
      <TabTrigger name="run" href="/run" />
      <TabTrigger name="leaderboard" href="/leaderboard" />
      <TabTrigger name="profile" href="/profile" />
      <TabTrigger name="social" href="/social" />
    </TabList>
    {!barHidden && <NudelTabBar darkSurface={dark} />}
  </Tabs>;
}
