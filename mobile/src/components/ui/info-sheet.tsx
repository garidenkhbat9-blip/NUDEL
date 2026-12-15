import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { palette } from '@/theme/tokens';
import { Action, Body, Heading, IconButton, Label } from './primitives';

export function InfoSheet({ visible, onClose, eyebrow, title, body }: { visible: boolean; onClose: () => void; eyebrow: string; title: string; body: string }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close information" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 24), marginTop: insets.top + 20 }]}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.top}><Label>{eyebrow}</Label><IconButton name="close" label="Close" onPress={onClose} /></View>
          <Heading style={{ fontSize: 34, lineHeight: 38 }}>{title}</Heading>
          <Body style={{ marginTop: 18, marginBottom: 28 }}>{body}</Body>
          <Action onPress={onClose} icon="check">Got it</Action>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#050D1BAA', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '90%', width: '100%', maxWidth: 620, backgroundColor: palette.pearl, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 28 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
});
