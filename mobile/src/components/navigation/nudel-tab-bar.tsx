import { ComponentProps, memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { BAR_RISE, RunningMan } from '@/components/ui/stride';
import { interaction, stride, type } from '@/theme/tokens';

const BAR_HEIGHT = 68;
const RUN = 60;

type IconKind = 'home' | 'leaderboard' | 'runner' | 'profile';

function TabIcon({ kind, color, active }: { kind: IconKind; color: string; active: boolean }) {
  const line = { stroke: color, strokeWidth: active ? 2.2 : 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    {kind === 'home' && <Path {...line} d="M4 10.5 12 4l8 6.5V20h-5.500v-6h-5v6H4Z" />}
    {kind === 'leaderboard' && <>
      <Rect {...line} x={3.5} y={11} width={5.5} height={9} />
      <Rect {...line} x={9} y={5} width={6} height={15} />
      <Rect {...line} x={15} y={13} width={5.5} height={7} />
    </>}
    {kind === 'runner' && <Path fill={color} d="M20.5 6c-2.61.7-5.67 1-8.5 1s-5.89-.3-8.5-1L3 8c1.86.5 4 .83 6 1v13h2v-6h2v6h2V9c2-.17 4.14-.5 6-1l-.5-2zM12 6c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z" />}
    {kind === 'profile' && <>
      <Circle {...line} cx={12} cy={8} r={4} />
      <Path {...line} d="M4.5 20v-1.500c0-2.8 3.4-4.5 7.5-4.500s7.5 1.7 7.5 4.500V20Z" />
    </>}
  </Svg>;
}

type TriggerProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

const Tab = memo(function Tab({ isFocused = false, kind, label, ...props }: TriggerProps & { kind: IconKind; label: string }) {
  const color = isFocused ? stride.blueDeep : stride.muted;
  return <Pressable {...props} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: isFocused }} aria-selected={isFocused}
    style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
    <View>
      <TabIcon kind={kind} color={color} active={isFocused} />
      {isFocused && <View style={styles.dot} />}
    </View>
    <Text numberOfLines={1} maxFontSizeMultiplier={1.15}
      style={[styles.label, { color, fontFamily: isFocused ? type.textBold : type.textMedium }]}>{label}</Text>
  </Pressable>;
});

const RunTab = memo(function RunTab({ isFocused = false, ...props }: TriggerProps) {
  return <Pressable {...props} accessibilityRole="tab" accessibilityLabel="Гүйлт" accessibilityHint="Гүйлт эхлэх дэлгэц рүү очно"
    accessibilityState={{ selected: isFocused }} aria-selected={isFocused}
    style={({ pressed }) => [styles.runTab, pressed && styles.pressed]}>
    <View style={[styles.run, isFocused && { backgroundColor: stride.blue }]}><RunningMan size={28} color={isFocused ? stride.card : stride.ink} /></View>
    <Text numberOfLines={1} maxFontSizeMultiplier={1.15}
      style={[styles.label, { color: isFocused ? stride.blueDeep : stride.muted, fontFamily: isFocused ? type.textBold : type.textMedium }]}>Гүйлт</Text>
  </Pressable>;
});

export const NudelTabBar = memo(function NudelTabBar() {
  const insets = useSafeAreaInsets();
  // The container starts BAR_RISE above the bar so the raised button stays inside
  // its parent's bounds and remains touchable on Android. box-none lets every
  // other touch in that strip fall through to the screen underneath.
  return <View pointerEvents="box-none" testID="bottom-nav" style={styles.container}>
    <View style={[styles.bar, { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View accessibilityRole="tablist" style={styles.row}>
        <TabTrigger name="home" asChild><Tab kind="home" label="Нүүр" /></TabTrigger>
        <TabTrigger name="leaderboard" asChild><Tab kind="leaderboard" label="Эрэмбэ" /></TabTrigger>
        <TabTrigger name="run" asChild><RunTab /></TabTrigger>
        <TabTrigger name="runner" asChild><Tab kind="runner" label="Дүр" /></TabTrigger>
        <TabTrigger name="profile" asChild><Tab kind="profile" label="Профайл" /></TabTrigger>
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  container: { flexShrink: 0, marginTop: -BAR_RISE, paddingTop: BAR_RISE, zIndex: 1 },
  bar: { borderTopWidth: 1, borderTopColor: stride.line, backgroundColor: stride.card, overflow: 'visible' },
  row: { flex: 1, flexDirection: 'row', maxWidth: 520, width: '100%', alignSelf: 'center', overflow: 'visible' },
  tab: { flex: 1, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dot: { position: 'absolute', top: -3, right: -5, width: 8, height: 8, borderRadius: 4, backgroundColor: stride.blue },
  runTab: { flex: 1, minWidth: 64, alignItems: 'center', justifyContent: 'flex-start', marginTop: -BAR_RISE + 4, gap: 4 },
  run: {
    width: RUN, height: RUN, borderRadius: RUN / 2, borderWidth: 3, borderColor: stride.halo, backgroundColor: stride.card,
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 11, lineHeight: 15 },
  pressed: { opacity: interaction.pressOpacity, transform: [{ scale: interaction.pressScale }] },
});
