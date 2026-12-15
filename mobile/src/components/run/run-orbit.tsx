import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { Icon } from '@/components/ui/icon';
import { runCopy } from '@/constants/run-copy';
import { motion, palette } from '@/theme/tokens';
import { mongolian } from './run-text';

/** The screen's main action: starts recording a run. */
export function RunOrbit({ onStart, disabled }: { onStart: () => void; disabled: boolean }) {
  const reduced = useReducedMotion();
  const [press] = useState(() => new Animated.Value(0));
  useEffect(() => () => press.stopAnimation(), [press]);
  function animate(toValue: number) {
    Animated.timing(press, { toValue, duration: reduced ? 0 : motion.press, useNativeDriver: true }).start();
  }
  return <View style={styles.stage}>
    <View pointerEvents="none" style={styles.outer} />
    <View pointerEvents="none" style={styles.orbit}><View style={styles.satellite} /></View>
    <Animated.View style={{ transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, reduced ? 1 : 0.96] }) }] }}>
      <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={runCopy.ready.start} accessibilityHint={runCopy.ready.startHint} accessibilityState={{ disabled }} onPress={onStart} onPressIn={() => animate(1)} onPressOut={() => animate(0)} style={[styles.core, disabled && { opacity: 0.55 }]}>
        <Icon name="run" size={32} />
        <Text style={styles.go} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{runCopy.ready.start}</Text>
      </Pressable>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  stage: { height: 252, alignItems: 'center', justifyContent: 'center', marginVertical: 8 },
  outer: { position: 'absolute', width: 244, height: 244, borderRadius: 122, borderWidth: 1, borderColor: palette.nightLine },
  orbit: { position: 'absolute', width: 218, height: 218, borderRadius: 109, borderWidth: 1, borderColor: '#4E7B71', transform: [{ rotate: '28deg' }] },
  satellite: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.mint, position: 'absolute', top: -5, left: 104 },
  core: { width: 178, height: 178, borderRadius: 89, backgroundColor: palette.mint, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderBottomWidth: 6, borderBottomColor: '#469C86' },
  go: { ...mongolian.bold, fontSize: 26, color: palette.ink, textAlign: 'center' },
});
