import type { PropsWithChildren, ReactNode } from 'react';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Icon, type IconName } from '@/components/ui/icon';
import { interaction, stride, type } from '@/theme/tokens';

/** Building blocks of the Stitch design: white cards, poster headlines, blue actions. */

/** How far the bar's run button rises over a screen; scrolling content ends above it. */
export const BAR_RISE = 24;

const press = { opacity: interaction.pressOpacity, transform: [{ scale: interaction.pressScale }] };

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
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
    solid: { backgroundColor: stride.blueDeep, borderColor: stride.blueDeep, color: stride.card },
  }[tone];
  return <View style={[styles.chip, { backgroundColor: look.backgroundColor, borderColor: look.borderColor }, style]}>
    {icon && <Icon name={icon} size={15} color={look.color} />}
    <Text style={[styles.chipText, { color: look.color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</Text>
  </View>;
}

export function Button({ label, icon, onPress, disabled = false, busy = false, tone = 'blue', hint, style }: {
  label: string; icon?: IconName; onPress: () => void; disabled?: boolean; busy?: boolean;
  tone?: 'blue' | 'outline'; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  const color = tone === 'blue' ? stride.card : stride.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, busy }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, tone === 'blue' ? styles.buttonBlue : styles.buttonOutline,
      disabled && { opacity: interaction.disabledOpacity }, pressed && press, style]}>
    {icon && <Icon name={icon} size={20} color={color} />}
    <Text style={[styles.buttonText, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</Text>
  </Pressable>;
}

/** A 48 dp round button. */
export function RoundButton({ icon, label, onPress, color = stride.ink, style }: {
  icon: IconName; label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle>;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.round, style, pressed && press]}>
    <Icon name={icon} size={22} color={color} />
  </Pressable>;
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
  return <View style={styles.segment} accessibilityRole="tablist">
    {items.map(item => {
      const on = item.id === value;
      return <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
        style={[styles.segmentItem, on && styles.segmentOn]}>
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
  card: {
    backgroundColor: stride.card, borderRadius: 20, borderWidth: 1, borderColor: stride.line, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  display: { fontFamily: type.display, color: stride.ink, letterSpacing: 0.2 },
  metric: { flexDirection: 'row', alignItems: 'baseline', gap: 4, minWidth: 0 },
  number: { fontFamily: type.metric, letterSpacing: -0.5, fontVariant: ['tabular-nums'], color: stride.ink, flexShrink: 1 },
  unit: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 18, color: stride.muted },
  chip: { minHeight: 30, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  chipText: { fontFamily: type.textSemibold, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  button: { minHeight: 52, borderRadius: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  buttonBlue: { backgroundColor: stride.blue },
  buttonOutline: { backgroundColor: stride.card, borderWidth: 1, borderColor: stride.line },
  buttonText: { fontFamily: type.textBold, fontSize: 15, lineHeight: 20, letterSpacing: 0.3 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSide: { flex: 1, minWidth: 0 },
  segment: { minHeight: 48, borderRadius: 24, backgroundColor: stride.line, padding: 4, flexDirection: 'row' },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: stride.card },
  segmentText: { fontFamily: type.textSemibold, fontSize: 13, lineHeight: 18, color: stride.muted },
});
