import { ComponentRef, PropsWithChildren, Ref, useEffect, useState } from 'react';
import { Animated, Pressable, PressableProps, ScrollView, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { layout, motion, palette, radii, type, typography } from '@/theme/tokens';
import { Icon, IconName } from './icon';
import { game } from '@/theme/game';

export function Label({ children, dark = false, style, ...props }: TextProps & { dark?: boolean }) {
  return <Text {...props} style={[styles.label, { color: dark ? palette.nightMuted : palette.muted }, style]}>{children}</Text>;
}
export function Body({ children, dark = false, style, ...props }: TextProps & { dark?: boolean }) {
  return <Text {...props} style={[styles.body, { color: dark ? palette.nightMuted : palette.muted }, style]}>{children}</Text>;
}
export function Heading({ children, dark = false, style, ...props }: TextProps & { dark?: boolean }) {
  return <Text accessibilityRole="header" {...props} style={[styles.heading, { color: dark ? palette.pearl : palette.ink }, style]}>{children}</Text>;
}
export function Badge({ children, dark = false, color }: PropsWithChildren<{ dark?: boolean; color?: string }>) {
  return <View style={[styles.badge, { backgroundColor: color ?? (dark ? palette.nightSurface : palette.mist) }]}><Label dark={dark} style={{ fontSize: 9, letterSpacing: 1.3 }}>{children}</Label></View>;
}
export function Action({ children, onPress, tone = 'dark', icon = 'arrow', disabled, compact = false, style, ...props }: PropsWithChildren<Omit<PressableProps, 'style'> & { tone?: 'dark' | 'mint' | 'light' | 'outline'; icon?: IconName | false; compact?: boolean; style?: StyleProp<ViewStyle> }>) {
  const dark = tone === 'dark';
  const reduced = useReducedMotion();
  return <Pressable {...props} onPress={onPress} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled}
    style={({ pressed }) => [styles.action, compact && styles.compactAction, tone === 'outline' ? styles.outline : { backgroundColor: dark ? palette.ink : tone === 'mint' ? palette.mint : palette.mist }, disabled && { opacity: 0.55 }, pressed && { opacity: 0.82, transform: [{ scale: reduced ? 1 : 0.98 }] }, style]}>
    <Text style={[styles.actionText, { color: dark ? palette.pearl : palette.ink }]}>{children}</Text>
    {icon && <Icon name={icon} color={dark ? palette.pearl : palette.ink} size={20} />}
  </Pressable>;
}
export function IconButton({ name, label, onPress, dark = false }: { name: IconName; label: string; onPress: () => void; dark?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, { borderColor: dark ? palette.nightLine : palette.line, opacity: pressed ? 0.55 : 1 }]}><Icon name={name} color={dark ? palette.pearl : palette.ink} size={20} /></Pressable>;
}
export function Page({ children, dark = false, scrollRef }: PropsWithChildren<{ dark?: boolean; scrollRef?: Ref<ComponentRef<typeof ScrollView>> }>) {
  const insets = useSafeAreaInsets();
  return <ScrollView ref={scrollRef} style={{ flex: 1, backgroundColor: dark ? palette.midnight : palette.pearl }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16, paddingBottom: 24, paddingLeft: insets.left, paddingRight: insets.right }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <View style={styles.page}>{children}</View>
  </ScrollView>;
}
export function PageTop({ chapter, title, right, dark = false }: { chapter: string; title: string; right?: React.ReactNode; dark?: boolean }) {
  return <View style={styles.pageTop}><View style={styles.gameBrand}><View style={styles.brandBadge}><Text style={styles.brandLetter}>N</Text></View><View style={{ gap: 4, flexShrink: 1, minWidth: 0 }}><Label dark={dark}>{chapter}</Label><Text style={[styles.wordmark, { color: dark ? palette.pearl : palette.ink }]}>{title}</Text></View></View>{right}</View>;
}
export function Reveal({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: motion.reveal, useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.distance, 0] }) }] }]}>{children}</Animated.View>;
}
export function Divider({ dark = false }: { dark?: boolean }) { return <View style={{ height: 1, backgroundColor: dark ? palette.nightLine : palette.line, marginVertical: 24 }} />; }
export function SectionRow({ title, detail, icon, onPress, dark = false }: { title: string; detail?: string; icon: IconName; onPress?: () => void; dark?: boolean }) {
  const content = <><Icon name={icon} color={dark ? palette.mint : palette.ink} /><View style={{ flex: 1, gap: 4 }}><Text style={{ fontFamily: type.medium, fontSize: 16, color: dark ? palette.pearl : palette.ink }}>{title}</Text>{detail && <Body dark={dark} style={{ fontSize: 12, lineHeight: 18 }}>{detail}</Body>}</View>{onPress ? <Icon name="chevron" color={dark ? palette.nightMuted : palette.muted} size={18} /> : <Label dark={dark} style={{ fontSize: 9 }}>SOON</Label>}</>;
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.sectionRow, { opacity: pressed ? 0.6 : 1 }]}>{content}</Pressable> : <View style={styles.sectionRow}>{content}</View>;
}
const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', paddingHorizontal: layout.gutter },
  pageTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 24 },
  wordmark: { fontFamily: type.bold, fontSize: 17, letterSpacing: -0.5 },
  label: { fontFamily: type.medium, fontSize: 10, letterSpacing: 1.3, lineHeight: 16 },
  body: { fontFamily: type.regular, fontSize: 14, lineHeight: 22 },
  heading: { fontFamily: type.bold, ...typography.hero },
  badge: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  action: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  compactAction: { minHeight: 48, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.pill },
  actionText: { fontFamily: type.bold, fontSize: 14, flexShrink: 1 },
  outline: { borderWidth: 1, borderColor: palette.line, backgroundColor: 'transparent' },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', gap: 16, alignItems: 'center', paddingVertical: 18, minHeight: 64 },
  gameBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  brandBadge: { width: 34, height: 38, backgroundColor: game.blue, borderRadius: 8, borderTopLeftRadius: 2, borderBottomWidth: 4, borderBottomColor: game.blueDeep, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { fontFamily: type.bold, fontSize: 23, color: game.lime, transform: [{ skewX: '-8deg' }] },
});
