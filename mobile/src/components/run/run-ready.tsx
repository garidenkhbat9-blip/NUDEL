import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BAR_RISE, Button, Card } from '@/components/ui/stride';
import WorldMap from '@/components/world/world-map';
import { runCopy, translateRunError } from '@/constants/run-copy';
import { stride, type } from '@/theme/tokens';

const { ready: copy } = runCopy;

/**
 * The Start screen: the city map, and under it one slim row with the GPS state and the button.
 * The map is the app's only WorldMap while this phase is shown: the active and
 * summary phases replace this view, each with its own.
 */
export function RunReady({ mapActive, gpsReady, territoryTotal, waiting, error, startFailed, onStart }: {
  mapActive: boolean;
  gpsReady: boolean;
  territoryTotal: number;
  waiting: boolean;
  error: string | null;
  startFailed: boolean;
  onStart: () => void;
}) {
  const insets = useSafeAreaInsets();
  const message = !waiting && error ? translateRunError(error) : null;

  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <View style={styles.map} testID="world-map-viewport">{mapActive && <WorldMap />}</View>

    <Card level="mid" style={[styles.sheet, { marginLeft: insets.left + 12, marginRight: insets.right + 12 }]}>
      {!!message && <Text accessibilityLiveRegion="polite" style={[styles.message, styles.error]}>{message}</Text>}
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.gps}>
            <View style={[styles.dot, { backgroundColor: gpsReady ? stride.mint : stride.idle }]} />
            <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{waiting ? copy.waiting : gpsReady ? 'GPS бэлэн' : 'GPS хайж байна'}</Text>
          </View>
          <Text style={styles.message} numberOfLines={1} maxFontSizeMultiplier={1.2}>Миний нутаг: {territoryTotal}</Text>
        </View>
        <Button label={startFailed ? copy.retry : copy.startShort} icon="play" hint={copy.startHint} disabled={waiting} busy={waiting} onPress={onStart} style={styles.start} />
      </View>
    </Card>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stride.card },
  map: { flex: 1, minHeight: 160 },
  // Overlaps the map's edge a little; the map keeps its credits clear of this much.
  sheet: { marginTop: -16, marginBottom: BAR_RISE + 8, paddingVertical: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontFamily: type.textSemibold, fontSize: 15, lineHeight: 20, color: stride.ink, flexShrink: 1 },
  message: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted },
  error: { color: stride.danger },
  start: { minHeight: 48, paddingHorizontal: 22 },
});
