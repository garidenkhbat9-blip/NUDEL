import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BAR_RISE, Button, Card, Chip, Display } from '@/components/ui/stride';
import WorldMap from '@/components/world/world-map';
import { runCopy, translateRunError } from '@/constants/run-copy';
import { stride, type } from '@/theme/tokens';
import { RunNumbers } from './run-numbers';

const { ready: copy } = runCopy;

/**
 * The Start screen: GPS state on top, the city map, and one card with one button.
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
  const message = waiting ? copy.waiting : error ? translateRunError(error) : null;

  return <View style={styles.screen}>
    <View style={[styles.top, { paddingTop: insets.top + 6, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
      <View style={styles.side}><Chip icon="gps" label={gpsReady ? 'GPS бэлэн' : 'Хайж байна'} tone={gpsReady ? 'green' : 'plain'} /></View>
      <Display size={22}>ЭХЛЭХ</Display>
      <View style={[styles.side, { alignItems: 'flex-end' }]}><Chip icon="flag" label={`${territoryTotal} нутаг`} style={{ alignSelf: 'flex-end' }} /></View>
    </View>

    <View style={styles.map} testID="world-map-viewport">{mapActive && <WorldMap />}</View>

    <Card style={[styles.sheet, { marginLeft: insets.left + 12, marginRight: insets.right + 12 }]}>
      <RunNumbers seconds={0} distanceKm={0} pace={null} />
      {message
        ? <Text accessibilityLiveRegion="polite" style={[styles.message, !!error && !waiting && styles.error]}>{message}</Text>
        : <Text style={styles.message}>Гүйсэн зам чинь дуусмагц нутаг болж тоологдоно.</Text>}
      <Button label={startFailed ? copy.retry : runCopy.map.startLabel} icon="play" hint={copy.startHint} disabled={waiting} busy={waiting} onPress={onStart} />
    </Card>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stride.canvas },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8, backgroundColor: stride.card, borderBottomWidth: 1, borderBottomColor: stride.line },
  side: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  map: { flex: 1, minHeight: 160 },
  // Overlaps the map's edge a little; the map keeps its credits clear of this much.
  sheet: { marginTop: -16, marginBottom: BAR_RISE + 8, gap: 12 },
  message: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted, textAlign: 'center' },
  error: { color: stride.danger },
});
