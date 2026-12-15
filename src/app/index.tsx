import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WorldMap from '@/components/world/world-map';
import { WorldStartBar } from '@/components/world/world-start-bar';
import { palette } from '@/theme/tokens';
import { useScreenActive } from '@/hooks/use-screen-active';

export default function WorldScreen() {
  const insets = useSafeAreaInsets();
  const active = useScreenActive();

  return <View style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
    <View style={styles.map} testID="world-map-viewport">{active && <WorldMap />}</View>
    <WorldStartBar />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.midnight },
  map: { flex: 1, minHeight: 0, overflow: 'hidden' },
});
