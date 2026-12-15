import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GameMark, GameMarkKind } from '@/components/ui/game-mark';
import { Icon } from '@/components/ui/icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { palette, type } from '@/theme/tokens';

export function CollectionSeal({ title, kind, color, onPress }: { title: string; kind: GameMarkKind; color: string; onPress: () => void }) {
  const reduced = useReducedMotion();
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title + ', future collectible. Learn more.'} style={({ pressed }) => [styles.seal, { opacity: pressed ? 0.8 : 1, transform: [{ translateY: pressed && !reduced ? -3 : 0 }] }]}>
    <GameMark kind={kind} size={76} color={color} />
    <View style={styles.lock}><Icon name="lock" size={12} color={palette.muted} /></View>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.soon}>FUTURE</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  seal: { flex: 1, minWidth: 82, alignItems: 'center', paddingVertical: 8, gap: 8 },
  lock: { marginTop: -23, backgroundColor: palette.pearl, borderRadius: 12, padding: 5 },
  title: { fontFamily: type.medium, color: palette.ink, fontSize: 12, textAlign: 'center' },
  soon: { fontFamily: type.medium, fontSize: 9, letterSpacing: 1.2, color: palette.muted },
});
