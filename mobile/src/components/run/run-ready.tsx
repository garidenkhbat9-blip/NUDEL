import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mongolian } from '@/components/run/run-text';
import { Icon } from '@/components/ui/icon';
import WorldMap from '@/components/world/world-map';
import { runCopy, translateRunError } from '@/constants/run-copy';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { alpha, palette, type } from '@/theme/tokens';

const { ready: copy } = runCopy;
const BUTTON = 112;
const GLOW = 8;

/**
 * The Start screen: the city map full screen, GPS state on top, one Start button.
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
  const reduced = useReducedMotion();
  const message = waiting ? copy.waiting : error ? translateRunError(error) : null;

  return <View style={styles.screen}>
    <View style={StyleSheet.absoluteFill} testID="world-map-viewport">{mapActive && <WorldMap />}</View>

    <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 12, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
      <View style={styles.status} accessible accessibilityLabel={`${gpsReady ? 'GPS бэлэн' : 'GPS хайж байна'}, ${territoryTotal} нутаг`}>
        <View style={[styles.statusDot, !gpsReady && { backgroundColor: palette.nightMuted }]} />
        <Text style={styles.statusText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{gpsReady ? 'GPS бэлэн' : 'GPS хайж байна'}</Text>
        <Text style={styles.statusCount} maxFontSizeMultiplier={1.3}>
          <Text style={styles.statusNumber}>{territoryTotal}</Text> нутаг
        </Text>
      </View>
    </View>

    <View pointerEvents="box-none" style={styles.bottom}>
      {!!message && <Text accessibilityLiveRegion="polite" style={[styles.message, !!error && !waiting && styles.error]}>{message}</Text>}
      <View style={styles.glow}>
        <Pressable
          disabled={waiting}
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel={startFailed ? copy.retry : runCopy.map.startLabel}
          accessibilityHint={copy.startHint}
          accessibilityState={{ disabled: waiting, busy: waiting }}
          style={({ pressed }) => [styles.start, waiting && { opacity: 0.55 }, pressed && !reduced && { transform: [{ scale: 0.96 }] }]}
        >
          <Icon name="play" size={34} color={palette.ink} />
          <Text style={styles.startText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{startFailed ? copy.retry : copy.start}</Text>
        </Pressable>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.midnight },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  status: {
    height: 48, borderRadius: 24, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: alpha(palette.midnight, 0.88), borderWidth: 1, borderColor: palette.nightLine,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.mint },
  statusText: { ...mongolian.semibold, flex: 1, fontSize: 14, lineHeight: 20, color: palette.pearl },
  statusCount: { ...mongolian.medium, fontSize: 14, lineHeight: 20, color: palette.nightMuted },
  statusNumber: { fontFamily: type.number, color: palette.pearl },
  // Leaves room for the bottom bar's raised Start hexagon (30).
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 30 + 20, alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  message: {
    ...mongolian.medium, fontSize: 13, lineHeight: 19, color: palette.pearl, textAlign: 'center', overflow: 'hidden',
    backgroundColor: alpha(palette.midnight, 0.88), borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8,
  },
  error: { color: palette.coral },
  glow: { padding: GLOW, borderRadius: BUTTON / 2 + GLOW, backgroundColor: alpha(palette.mint, 0.18) },
  start: {
    width: BUTTON, height: BUTTON, borderRadius: BUTTON / 2, backgroundColor: palette.mint,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  startText: { ...mongolian.bold, fontSize: 17, lineHeight: 22, color: palette.ink },
});
