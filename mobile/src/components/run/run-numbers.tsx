import { StyleSheet, Text, View } from 'react-native';
import { Metric } from '@/components/ui/stride';
import { formatDuration } from '@/location/run-time';
import { formatPace } from '@/stats/home-stats';
import { stride, type } from '@/theme/tokens';

/** Time, distance and pace on one line, so the map keeps the screen. */
export function RunNumbers({ seconds, distanceKm, pace }: { seconds: number; distanceKm: number; pace: number | null }) {
  const duration = formatDuration(seconds), distance = distanceKm.toFixed(2), speed = formatPace(pace);
  return <View style={styles.row}>
    <View style={styles.cell} accessible accessibilityLabel={`Хугацаа: ${duration}`}>
      <Metric value={duration} size={24} center />
      <Text style={styles.label} maxFontSizeMultiplier={1.15}>Хугацаа</Text>
    </View>
    <View style={styles.rule} />
    <View style={styles.cell} accessible accessibilityLabel={`${distance} км`}>
      <Metric value={distance} size={24} center />
      <Text style={styles.label} maxFontSizeMultiplier={1.15}>км</Text>
    </View>
    <View style={styles.rule} />
    <View style={styles.cell} accessible accessibilityLabel={`Дундаж хурд ${speed} нэг км-т`}>
      <Metric value={speed} size={24} center />
      <Text style={styles.label} maxFontSizeMultiplier={1.15}>Хурд /км</Text>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  label: { fontFamily: type.textMedium, fontSize: 12, lineHeight: 16, color: stride.muted, textAlign: 'center' },
  row: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  rule: { width: 1, marginVertical: 6, backgroundColor: stride.line },
});
