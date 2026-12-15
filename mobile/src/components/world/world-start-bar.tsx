import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { mongolian } from '@/components/run/run-text';
import { Icon } from '@/components/ui/icon';
import { gpsLabel, runCopy } from '@/constants/run-copy';
import { useActiveRun } from '@/hooks/use-active-run';
import { useForegroundLocation } from '@/hooks/use-foreground-location';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { formatDuration } from '@/location/run-time';
import { palette, type } from '@/theme/tokens';

const { map: copy, ready } = runCopy;
const BUTTON = 78;
const RING = 4;
/** How far the button rises over the map. The map keeps its credits clear of this. */
const RISE = 28;

export function WorldStartBar() {
  const run = useActiveRun();
  const { status } = useForegroundLocation({ enabled: !run.active });
  const reduced = useReducedMotion();
  const duration = formatDuration(run.elapsedSeconds);

  // The negative margin sits on the container, not the button, so the raised
  // part stays inside its parent's bounds and remains touchable on Android.
  return <View pointerEvents="box-none" style={styles.container} testID="world-action-strip">
    <View style={styles.surface} />
    {run.active ? <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${copy.returnToRun}, ${duration}`}
      onPress={() => router.navigate('/run')}
      style={({ pressed }) => [styles.return, pressed && !reduced && styles.pressed]}
    >
      <View style={styles.dot} />
      <Text style={styles.returnTime} maxFontSizeMultiplier={1.3}>{duration}</Text>
      <Text style={styles.returnText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{copy.returnToRun}</Text>
    </Pressable> : <>
      <View pointerEvents="none" style={styles.side}>
        <Icon name="run" size={16} color={palette.nightMuted} />
        <Text style={styles.sideText} maxFontSizeMultiplier={1.3}>{copy.activity}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.startLabel}
        accessibilityHint={ready.startHint}
        onPress={() => router.navigate({ pathname: '/run', params: { start: '1' } })}
        style={styles.start}
      >
        {({ pressed }) => <>
          <View style={[styles.button, pressed && !reduced && styles.pressed]}>
            <Icon name="play" size={36} color={palette.ink} />
          </View>
          <Text style={styles.startText} maxFontSizeMultiplier={1.3}>{ready.start}</Text>
        </>}
      </Pressable>
      <View pointerEvents="none" style={styles.side}>
        <Icon name="signal" size={16} color={palette.nightMuted} />
        <Text style={styles.sideText} maxFontSizeMultiplier={1.3}>{gpsLabel(status)}</Text>
      </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  // A fixed minimum keeps the map from resizing when the button changes.
  container: { minHeight: 108, marginTop: -RISE, paddingHorizontal: 12, paddingBottom: 4, flexDirection: 'row', zIndex: 1 },
  surface: { position: 'absolute', top: RISE, right: 0, bottom: 0, left: 0, backgroundColor: palette.midnight },
  side: { flex: 1, minWidth: 0, marginTop: RISE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  sideText: { ...mongolian.medium, flexShrink: 1, color: palette.nightMuted, fontSize: 12, lineHeight: 16 },
  start: { alignItems: 'center' },
  button: {
    width: BUTTON + RING * 2, height: BUTTON + RING * 2, borderRadius: BUTTON / 2 + RING,
    borderWidth: RING, borderColor: palette.midnight, backgroundColor: palette.mint,
    alignItems: 'center', justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.96 }] },
  startText: { ...mongolian.bold, color: palette.pearl, fontSize: 14, lineHeight: 18 },
  return: {
    flex: 1, minHeight: 56, marginTop: RISE, alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 28, backgroundColor: palette.mint,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.ink },
  returnTime: { fontFamily: type.bold, fontSize: 18, color: palette.ink, fontVariant: ['tabular-nums'] },
  returnText: { ...mongolian.bold, flexShrink: 1, fontSize: 15, color: palette.ink },
});
