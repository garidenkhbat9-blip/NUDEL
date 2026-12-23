import { StyleSheet, Text, View } from 'react-native';
import { Metric } from '@/components/ui/stride';
import { formatDuration } from '@/location/run-time';
import { formatPace } from '@/stats/home-stats';
import { stride, type } from '@/theme/tokens';

/** Time large, distance and pace under it: the same block before and during a run. */
export function RunNumbers({ seconds, distanceKm, pace, large = false }: { seconds: number; distanceKm: number; pace: number | null; large?: boolean }) {
  const duration = formatDuration(seconds), distance = distanceKm.toFixed(2), speed = formatPace(pace);
  return <View style={{ gap: large ? 12 : 8 }}>
    <View accessible accessibilityLabel={`Хугацаа: ${duration}`}>
      <Metric value={duration} size={large ? 54 : 40} center />
      <Text style={styles.label}>ХУГАЦАА</Text>
    </View>
    <View style={styles.row}>
      <View style={styles.cell} accessible accessibilityLabel={`${distance} км`}>
        <Metric value={distance} unit="км" size={large ? 30 : 24} center />
        <Text style={styles.label}>ЗАЙ</Text>
      </View>
      <View style={styles.rule} />
      <View style={styles.cell} accessible accessibilityLabel={`Дундаж хурд ${speed} нэг км-т`}>
        <Metric value={speed} unit="/км" size={large ? 30 : 24} center />
        <Text style={styles.label}>ДУНДАЖ ХУРД</Text>
      </View>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  label: { fontFamily: type.textBold, fontSize: 11, lineHeight: 15, letterSpacing: 0.4, color: stride.muted, textAlign: 'center' },
  row: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: stride.line, paddingVertical: 10 },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 6 },
  rule: { width: 1, backgroundColor: stride.line },
});
