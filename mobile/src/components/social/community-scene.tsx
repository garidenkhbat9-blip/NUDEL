import { StyleSheet, Text, View } from 'react-native';
import { GameMark } from '@/components/ui/game-mark';
import { Label } from '@/components/ui/primitives';
import { palette, type } from '@/theme/tokens';

/** A conceptual crew crest, not an existing crew, player, or invitation. */
export function CommunityScene() {
  return <View style={styles.scene} accessible accessibilityLabel="Future crew identity illustration. No crew joined.">
    <View style={styles.left}><Text style={styles.word}>BETTER{'\n'}IN GOOD{'\n'}COMPANY.</Text><Label style={styles.caption}>YOUR FUTURE CREW</Label></View>
    <View style={styles.pennant}><GameMark kind="crew" color={palette.violet} size={100} /><View style={styles.stitch} /><Text style={styles.empty}>UNFORMED</Text></View>
    <View style={styles.orbit} />
  </View>;
}
const styles = StyleSheet.create({
  scene: { minHeight: 224, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: palette.lavender, borderRadius: 24, borderBottomLeftRadius: 4, padding: 22, marginVertical: 24, overflow: 'hidden' },
  left: { flex: 1, gap: 18, zIndex: 1 },
  word: { fontFamily: type.bold, fontSize: 25, lineHeight: 27, letterSpacing: -1.1, color: palette.violetInk },
  caption: { fontSize: 9, color: palette.violetInk },
  pennant: { alignItems: 'center', backgroundColor: '#DED4F0', paddingHorizontal: 10, paddingTop: 8, paddingBottom: 16, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, transform: [{ rotate: '7deg' }], zIndex: 1 },
  stitch: { width: 50, height: 1, backgroundColor: '#B1A0CF', marginBottom: 10 },
  empty: { fontFamily: type.bold, fontSize: 8, letterSpacing: 1.4, color: palette.violetInk },
  orbit: { position: 'absolute', width: 240, height: 240, borderRadius: 120, borderWidth: 1, borderColor: '#D4C8E8', right: -90, bottom: -140 },
});
