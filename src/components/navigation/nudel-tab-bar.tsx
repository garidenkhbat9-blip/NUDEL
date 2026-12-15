import { ComponentProps, memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { palette, type } from '@/theme/tokens';

const BAR_HEIGHT = 92;
const HEX_WIDTH = 66;
const HEX_HEIGHT = 62;
const HEX_BORDER = 4;
/** How far the hexagon rises above the bar. */
const RISE = 30;

type IconKind = 'home' | 'runner' | 'leaderboard' | 'profile';
type Colors = { background: string; border: string; active: string; inactive: string };

const light: Colors = { background: palette.white, border: palette.line, active: palette.ink, inactive: palette.muted };
const dark: Colors = { background: palette.midnight, border: palette.nightLine, active: palette.mint, inactive: palette.nightMuted };

function TabIcon({ kind, color }: { kind: IconKind; color: string }) {
  const stroke = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    {kind === 'home' && <Path {...stroke} d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1Z" />}
    {kind === 'runner' && <>
      <Circle {...stroke} cx={14} cy={4.5} r={2} />
      <Path {...stroke} d="m6 12 3-3.5 4.5 1 2.5 3.5 3 .5M9.5 21l2-5.5 3 2.5V21M11.5 15.5l1.5-6M5 18l3-1.5 1.5-3" />
    </>}
    {kind === 'leaderboard' && <Path {...stroke} d="M4 20V13h5v7M9 20V8h6v12M15 20v-5h5v5M3 20h18" />}
    {kind === 'profile' && <>
      <Circle {...stroke} cx={12} cy={8} r={4} />
      <Path {...stroke} d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>}
  </Svg>;
}

type TriggerProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

const Tab = memo(function Tab({ isFocused = false, kind, label, colors, ...props }: TriggerProps & {
  kind: IconKind; label: string; colors: Colors;
}) {
  const color = isFocused ? colors.active : colors.inactive;
  return <Pressable
    {...props}
    accessibilityRole="tab"
    accessibilityLabel={label}
    accessibilityState={{ selected: isFocused }}
    aria-selected={isFocused}
    style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
  >
    <TabIcon kind={kind} color={color} />
    <Text numberOfLines={1} maxFontSizeMultiplier={1.2}
      style={[styles.label, { color, fontFamily: isFocused ? type.textSemibold : type.textMedium }]}>{label}</Text>
  </Pressable>;
});

const StartTab = memo(function StartTab({ isFocused = false, colors, ...props }: TriggerProps & { colors: Colors }) {
  const inset = HEX_BORDER / 2;
  const points = [
    [HEX_WIDTH / 4, inset], [HEX_WIDTH * 3 / 4, inset], [HEX_WIDTH - inset, HEX_HEIGHT / 2],
    [HEX_WIDTH * 3 / 4, HEX_HEIGHT - inset], [HEX_WIDTH / 4, HEX_HEIGHT - inset], [inset, HEX_HEIGHT / 2],
  ].map(point => point.join(',')).join(' ');
  return <Pressable
    {...props}
    accessibilityRole="tab"
    accessibilityLabel="Эхлэх"
    accessibilityHint="Гүйлт эхлэх дэлгэц рүү очно"
    accessibilityState={{ selected: isFocused }}
    aria-selected={isFocused}
    style={({ pressed }) => [styles.startTab, pressed && styles.pressed]}
  >
    <Svg width={HEX_WIDTH} height={HEX_HEIGHT} viewBox={`0 0 ${HEX_WIDTH} ${HEX_HEIGHT}`}>
      <Polygon points={points} fill={palette.mint} stroke={colors.background} strokeWidth={HEX_BORDER} strokeLinejoin="round" />
      <Path d="M27 21.5v19l15.5-9.5Z" fill={palette.ink} stroke={palette.ink} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
    <Text numberOfLines={1} maxFontSizeMultiplier={1.2}
      style={[styles.label, { color: isFocused ? colors.active : colors.inactive, fontFamily: isFocused ? type.textSemibold : type.textMedium }]}>Эхлэх</Text>
  </Pressable>;
});

export const NudelTabBar = memo(function NudelTabBar({ darkSurface }: { darkSurface: boolean }) {
  const insets = useSafeAreaInsets();
  const colors = darkSurface ? dark : light;
  // The container starts RISE above the bar so the raised hexagon stays inside
  // its parent's bounds and remains touchable on Android. box-none lets every
  // other touch in that strip fall through to the screen underneath.
  return <View pointerEvents="box-none" testID="bottom-nav" style={styles.container}>
    <View style={[styles.bar, {
      height: Math.max(BAR_HEIGHT, 60 + insets.bottom),
      paddingBottom: insets.bottom,
      paddingLeft: insets.left,
      paddingRight: insets.right,
      backgroundColor: colors.background,
      borderTopColor: colors.border,
    }]}>
      <View accessibilityRole="tablist" style={styles.row}>
        <TabTrigger name="home" asChild><Tab kind="home" label="Нүүр" colors={colors} /></TabTrigger>
        <TabTrigger name="runner" asChild><Tab kind="runner" label="Дүр" colors={colors} /></TabTrigger>
        <TabTrigger name="run" asChild><StartTab colors={colors} /></TabTrigger>
        <TabTrigger name="leaderboard" asChild><Tab kind="leaderboard" label="Чансаа" colors={colors} /></TabTrigger>
        <TabTrigger name="profile" asChild><Tab kind="profile" label="Би" colors={colors} /></TabTrigger>
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  container: { flexShrink: 0, marginTop: -RISE, paddingTop: RISE, zIndex: 1 },
  bar: { borderTopWidth: 1, overflow: 'visible' },
  row: { flex: 1, flexDirection: 'row', maxWidth: 520, width: '100%', alignSelf: 'center', overflow: 'visible' },
  tab: { flex: 1, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  startTab: { flex: 1, minWidth: 72, alignItems: 'center', justifyContent: 'flex-start', marginTop: -RISE, gap: 2 },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: 0 },
  pressed: { opacity: 0.7 },
});
