import { ComponentProps, memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import { interaction, palette, type } from '@/theme/tokens';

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

/**
 * Five plain icons: a house, a person, a podium and a portrait, plus the raised
 * Start cell. Outline when inactive, filled when active — the usual mobile
 * convention, so the meaning is readable before the styling is.
 */
function TabIcon({ kind, color, active }: { kind: IconKind; color: string; active: boolean }) {
  const line = {
    stroke: color, strokeWidth: 1.9,
    strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none',
  } as const;
  const solid = { ...line, fill: color };
  const s = active ? solid : line;

  return <Svg width={24} height={24} viewBox="0 0 24 24">
    {kind === 'home' && <Path {...s} d="M3.8 10.9 12 3.1l8.2 7.8v8.3a1.8 1.8 0 0 1-1.8 1.8H5.6a1.8 1.8 0 0 1-1.8-1.8Z" />}

    {kind === 'runner' && <>
      <Circle {...s} cx={12} cy={7.8} r={3.6} />
      <Path {...s} d={active ? 'M4.6 20.9a7.4 7.4 0 0 1 14.8 0Z' : 'M4.6 20.9a7.4 7.4 0 0 1 14.8 0'} />
    </>}

    {/* Filled bars carry no stroke, or the three would touch at this size. */}
    {kind === 'leaderboard' && <>
      <Rect {...(active ? { fill: color } : line)} x={4.2} y={11.4} width={4.2} height={9.5} rx={1.3} />
      <Rect {...(active ? { fill: color } : line)} x={9.9} y={8.3} width={4.2} height={12.6} rx={1.3} />
      <Rect {...(active ? { fill: color } : line)} x={15.6} y={13.6} width={4.2} height={7.3} rx={1.3} />
    </>}

    {kind === 'profile' && <>
      <Circle {...line} cx={12} cy={12} r={8.7} />
      <Circle {...s} cx={12} cy={9.8} r={2.7} />
      <Path {...line} d="M7.4 18.1a5 5 0 0 1 9.2 0" />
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
    <TabIcon kind={kind} color={color} active={isFocused} />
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
  pressed: { opacity: interaction.pressOpacity, transform: [{ scale: interaction.pressScale }] },
});
