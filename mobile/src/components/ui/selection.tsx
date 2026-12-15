import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { palette, type } from '@/theme/tokens';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

export function Selection<T extends string>({ options, value, onChange, dark = false, label }: { options: readonly { value: T; label: string; disabled?: boolean }[]; value: T; onChange: (value: T) => void; dark?: boolean; label: string }) {
  const reduced = useReducedMotion();
  return <View accessibilityRole="tablist" accessibilityLabel={label}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
    {options.map(option => <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.label} accessibilityState={{ selected: value === option.value, disabled: !!option.disabled }} aria-selected={value === option.value} disabled={option.disabled} onPress={() => onChange(option.value)}
      style={({ pressed }) => [styles.option, { backgroundColor: value === option.value ? (dark ? palette.mint : palette.ink) : 'transparent', borderColor: value === option.value ? 'transparent' : (dark ? palette.nightLine : palette.line), opacity: option.disabled ? 0.5 : pressed ? 0.65 : 1, transform: [{ translateY: pressed && !reduced ? 2 : 0 }] }]}>
      <Text style={[styles.text, { color: value === option.value ? (dark ? palette.ink : palette.pearl) : (dark ? palette.nightMuted : palette.muted) }]}>{option.label}</Text>
    </Pressable>)}
  </ScrollView></View>;
}
const styles = StyleSheet.create({ row: { gap: 7, paddingVertical: 4, paddingRight: 2 }, option: { minHeight: 48, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' }, text: { fontFamily: type.medium, fontSize: 12 } });
