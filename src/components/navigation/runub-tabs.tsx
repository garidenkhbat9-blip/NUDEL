import { usePathname } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { StatusBar } from 'expo-status-bar';
import { PremiumBottomBar } from './premium-bottom-bar';
import { palette } from '@/theme/tokens';
import { useGameTheme } from '@/theme/game';

export default function RunubTabs() {
  const pathname = usePathname();
  const theme = useGameTheme();
  const dark = pathname === '/' || pathname === '/run';
  const surface = pathname === '/runner' ? theme.background : dark ? palette.midnight : palette.pearl;
  return <Tabs style={{ flex: 1, backgroundColor: surface }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <TabSlot detachInactiveScreens style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} />
    <TabList style={{ display: 'none' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <TabTrigger name="world" href="/" />
      <TabTrigger name="run" href="/run" />
      <TabTrigger name="social" href="/social" />
      <TabTrigger name="runner" href="/runner" />
      <TabTrigger name="profile" href="/profile" />
    </TabList>
    <PremiumBottomBar surfaceColor={surface} />
  </Tabs>;
}
