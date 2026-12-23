import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';
import { Icon, type IconName } from '@/components/ui/icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { elevation, interaction, motion, radii, space, stride, type } from '@/theme/tokens';

/** Building blocks of the Stitch design: white cards, poster headlines, blue actions. */

/** How far the bar's run button rises over a screen; scrolling content ends above it. */
export const BAR_RISE = 24;

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Everything tappable answers the moment a finger lands: it sinks a little, off the JS thread. */
export function Press({ style, children, onPressIn, onPressOut, ...props }: Omit<PressableProps, 'style' | 'children'> & PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const [down, setDown] = useState(false);
  const reduced = useReducedMotion();
  return <AnimatedPressable {...props} pressRetentionOffset={12}
    onPressIn={event => { setDown(true); onPressIn?.(event); }}
    onPressOut={event => { setDown(false); onPressOut?.(event); }}
    style={[style, {
      transform: [{ scale: down && !reduced ? interaction.pressScale : 1 }], transitionProperty: 'transform',
      transitionDuration: motion.press, transitionTimingFunction: EASE_OUT,
    }, down && reduced && { opacity: interaction.pressOpacity }]}>{children}</AnimatedPressable>;
}

/** Three depths: `high` for a screen's one lead, `mid` for what follows it, `low` for the rest. */
export function Card({ children, level = 'low', style }: PropsWithChildren<{ level?: 'low' | 'mid' | 'high'; style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, elevation[level], style]}>{children}</View>;
}

/** Rows clipped to the card's corners; the clip sits inside, or iOS would cut the shadow off too. */
export function ListCard({ children }: PropsWithChildren) {
  return <Card style={{ padding: 0 }}><View style={{ borderRadius: radii.md, overflow: 'hidden' }}>{children}</View></Card>;
}

const HEX = 34;
/** The territory grid, faint, behind a blue lead card. */
export function HexField() {
  const cells = Array.from({ length: 7 * 13 }, (_, index) => {
    const row = Math.floor(index / 13), column = index % 13, width = Math.sqrt(3) * HEX;
    const x = column * width + (row % 2) * width / 2, y = row * HEX * 1.5;
    const points = Array.from({ length: 6 }, (__, corner) => {
      const angle = Math.PI / 3 * corner - Math.PI / 2;
      return `${(x + (HEX - 2) * Math.cos(angle)).toFixed(1)},${(y + (HEX - 2) * Math.sin(angle)).toFixed(1)}`;
    }).join(' ');
    return { points, fill: [0.05, 0.02, 0.09, 0.03, 0.06][(row * 3 + column * 7) % 5] };
  });
  return <Svg style={StyleSheet.absoluteFill} width={700} height={360}>
    {cells.map((cell, index) => <Polygon key={index} points={cell.points} fill={stride.onBlue} fillOpacity={cell.fill} />)}
  </Svg>;
}

/** Oswald, upper case. It has Ө and Ү, unlike the fonts used for numbers. */
export function Display({ children, size = 22, style }: PropsWithChildren<{ size?: number; style?: StyleProp<TextStyle> }>) {
  return <Text accessibilityRole="header" maxFontSizeMultiplier={1.15}
    style={[styles.display, { fontSize: size, lineHeight: Math.round(size * 1.3) }, style]}>{children}</Text>;
}

/** A number with its unit. Lexend has no ′, so pace marks use the plain ones. */
export function Metric({ value, unit, size = 22, color = stride.ink, center = false }: {
  value: string; unit?: string; size?: number; color?: string; center?: boolean;
}) {
  return <View style={[styles.metric, center && { justifyContent: 'center' }]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1}
      style={[styles.number, { fontSize: size, lineHeight: Math.round(size * 1.25), color }]}>
      {value.replace(/′/g, "'").replace(/″/g, '"')}
    </Text>
    {!!unit && <Text style={styles.unit} maxFontSizeMultiplier={1.1}>{unit}</Text>}
  </View>;
}

export function Chip({ label, icon, tone = 'plain', style }: {
  label: string; icon?: IconName; tone?: 'plain' | 'green' | 'blue' | 'ink' | 'solid'; style?: StyleProp<ViewStyle>;
}) {
  const look = {
    plain: { backgroundColor: stride.wash, borderColor: stride.line, color: stride.ink },
    green: { backgroundColor: stride.greenWash, borderColor: stride.greenWash, color: stride.green },
    blue: { backgroundColor: stride.blueWash, borderColor: stride.blueWash, color: stride.blueDeep },
    ink: { backgroundColor: stride.ink, borderColor: stride.ink, color: stride.card },
    solid: { backgroundColor: stride.onWhite, borderColor: stride.onWhite, color: stride.onBlue },
  }[tone];
  return <View style={[styles.chip, { backgroundColor: look.backgroundColor, borderColor: look.borderColor }, style]}>
    {icon && <Icon name={icon} size={15} color={look.color} />}
    <Text style={[styles.chipText, { color: look.color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</Text>
  </View>;
}

export function Button({ label, icon, onPress, disabled = false, busy = false, tone = 'blue', hint, style }: {
  label: string; icon?: IconName; onPress: () => void; disabled?: boolean; busy?: boolean;
  tone?: 'blue' | 'outline' | 'white' | 'quiet'; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  const color = tone === 'blue' ? stride.onBlue : tone === 'white' ? stride.onWhite : tone === 'quiet' ? stride.danger : stride.ink;
  return <Press accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, busy }}
    disabled={disabled} onPress={onPress}
    style={[styles.button, tone === 'blue' ? styles.buttonBlue : tone === 'white' ? styles.buttonWhite : tone === 'outline' && styles.buttonOutline,
      disabled && { opacity: interaction.disabledOpacity }, style]}>
    {icon && <Icon name={icon} size={20} color={color} />}
    <Text style={[styles.buttonText, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</Text>
  </Press>;
}

/** A 48 dp round button. */
export function RoundButton({ icon, label, onPress, color = stride.ink, style }: {
  icon: IconName; label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle>;
}) {
  return <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.round, style]}>
    <Icon name={icon} size={22} color={color} />
  </Press>;
}

/** The top of a tab's own screen: a large title, no way back because there is nowhere to go back to. */
export function LargeTitle({ title, right }: { title: string; right?: ReactNode }) {
  return <View style={styles.large}><Display size={34} style={{ flexShrink: 1 }}>{title}</Display>{right}</View>;
}

/** Back on the left, a centred title, and room for one thing on the right. */
export function ScreenHeader({ title, onBack = () => router.navigate('/'), right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return <View style={styles.header}>
    <View style={styles.headerSide}><RoundButton icon="back" label="Буцах" onPress={onBack} style={{ marginLeft: -12 }} /></View>
    <Display size={22}>{title}</Display>
    <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
  </View>;
}

export function Segment<T extends string>({ items, value, onChange }: {
  items: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void;
}) {
  const reduced = useReducedMotion(), index = items.findIndex(item => item.id === value);
  return <View style={styles.segment} accessibilityRole="tablist">
    <View style={styles.segmentLane} pointerEvents="none">
      <Animated.View style={[styles.segmentThumb, {
        width: `${100 / items.length}%`, transform: [{ translateX: `${index * 100}%` }],
        transitionProperty: 'transform', transitionDuration: reduced ? 0 : motion.select, transitionTimingFunction: EASE_OUT,
      }]} />
    </View>
    {items.map(item => {
      const on = item.id === value;
      return <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.segmentItem}>
        <Text style={[styles.segmentText, on && { color: stride.ink, fontFamily: type.textBold }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

/** The runner you wear, in the design's blue-to-mint ring. */
export function RingAvatar({ portrait, size, ring = 3, initial }: { portrait: string | null; size: number; ring?: number; initial?: string }) {
  const inner = size - ring * 2 - 4;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs><LinearGradient id="ring" x1="1" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={stride.blue} /><Stop offset="1" stopColor={stride.mint} />
      </LinearGradient></Defs>
      <Circle cx={size / 2} cy={size / 2} r={(size - ring) / 2} stroke="url(#ring)" strokeWidth={ring} fill={stride.card} />
    </Svg>
    <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: stride.blueWash, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {portrait
        ? <Image source={{ uri: portrait }} contentFit="contain" style={{ width: '100%', height: '100%' }} accessible={false} />
        : initial ? <Text style={[styles.number, { fontFamily: type.textBold, fontSize: inner * 0.42 }]}>{initial}</Text>
          : <Icon name="profile" size={Math.round(inner * 0.5)} color={stride.faint} />}
    </View>
  </View>;
}

/** The running figure of the design's centre button. */
export function RunningMan({ size = 28, color = stride.ink }: { size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path fill={color} d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9 1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z" />
  </Svg>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: stride.card, borderRadius: radii.md, padding: space.md },
  display: { fontFamily: type.display, color: stride.ink, letterSpacing: 0.2 },
  metric: { flexDirection: 'row', alignItems: 'baseline', gap: 4, minWidth: 0 },
  number: { fontFamily: type.metric, letterSpacing: -0.5, fontVariant: ['tabular-nums'], color: stride.ink, flexShrink: 1 },
  unit: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.muted },
  chip: { minHeight: 30, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  chipText: { fontFamily: type.textSemibold, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  button: { minHeight: 52, borderRadius: radii.pill, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  buttonBlue: { backgroundColor: stride.blue, ...elevation.mid },
  buttonWhite: { backgroundColor: stride.onBlue },
  buttonOutline: { backgroundColor: stride.card, borderWidth: 1, borderColor: stride.line },
  buttonText: { fontFamily: type.textBold, fontSize: 15, lineHeight: 20, letterSpacing: 0.3 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  large: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSide: { flex: 1, minWidth: 0 },
  segment: { minHeight: 48, borderRadius: radii.pill, backgroundColor: stride.line, padding: space.xs, flexDirection: 'row' },
  segmentItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentLane: { position: 'absolute', top: space.xs, bottom: space.xs, left: space.xs, right: space.xs },
  segmentThumb: { height: '100%', borderRadius: radii.pill, backgroundColor: stride.card, ...elevation.low },
  segmentText: { fontFamily: type.textSemibold, fontSize: 13, lineHeight: 18, color: stride.muted },
});
