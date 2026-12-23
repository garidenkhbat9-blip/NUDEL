import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Modal, StyleSheet, Text, Vibration, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { equipRunner } from '@/characters/equipped';
import { figures } from '@/characters/figures';
import { Button, Display, HexField } from '@/components/ui/stride';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { outfitOf, runnerInfo } from '@/progress/content';
import { celebrated, useProgress } from '@/progress/store';
import { elevation, palette, alpha, radii, space, stride, type } from '@/theme/tokens';

const arrive = { from: { opacity: 0, transform: [{ scale: 0.92 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const fade = { from: { opacity: 0 }, to: { opacity: 1 } };

/** Shows each newly unlocked look once, one after another. */
export function UnlockCelebration() {
  const { celebrate } = useProgress().progress;
  const reduced = useReducedMotion();
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const key = celebrate[0], [id, look] = (key ?? ':').split(':'), runner = runnerInfo(id);
  useEffect(() => { if (key) Vibration.vibrate(60); }, [key]);
  // A look that has left the app must not block the ones behind it.
  useEffect(() => { if (key && !runner) void celebrated(key); }, [key, runner]);
  if (!key || !runner) return null;
  const outfit = outfitOf(Number(look));

  async function wear() {
    setBusy(true); setFailed(false);
    try { await equipRunner(id, outfit); await celebrated(key); } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => void celebrated(key)}>
    <View style={styles.shade}>
      <Animated.View key={key} accessibilityViewIsModal style={[styles.card, elevation.high, {
        animationName: reduced ? fade : arrive, animationDuration: 260, animationTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
      }]}>
        <View style={styles.stage}>
          <View style={styles.clip}><HexField /></View>
          <Image source={figures[`${id}-${outfit}`]} contentFit="contain" contentPosition="bottom" style={{ flex: 1 }} accessible={false} />
        </View>
        <View style={{ padding: space.md, gap: space.md }}>
          <View style={{ alignItems: 'center', gap: space.xs }} accessibilityLiveRegion="polite">
            <Text style={styles.small}>{Number(look) ? 'Шинэ хувцас нээгдлээ' : 'Шинэ дүр нээгдлээ'}</Text>
            <Display size={28} style={{ textAlign: 'center' }}>{runner.name.toUpperCase()}</Display>
            <Text style={styles.small}>{runner.looks[Number(look)]}</Text>
          </View>
          {failed && <Text style={[styles.small, { color: stride.danger, textAlign: 'center' }]}>Сонголт хадгалагдсангүй. Дахин оролдоно уу.</Text>}
          <View style={{ gap: space.sm }}>
            <Button label="Энэ дүрээр гүйх" onPress={() => void wear()} disabled={busy} busy={busy} />
            <Button label={celebrate.length > 1 ? `Дараагийнх (${celebrate.length - 1})` : 'Дараа'} tone="outline" onPress={() => void celebrated(key)} disabled={busy} />
          </View>
        </View>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  shade: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: alpha(palette.midnight, 0.72) },
  card: { width: '100%', maxWidth: 360, borderRadius: radii.lg, backgroundColor: stride.card },
  stage: { height: 260, paddingTop: space.md, backgroundColor: stride.blue, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  clip: { ...StyleSheet.absoluteFill, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, overflow: 'hidden' },
  small: { fontFamily: type.textMedium, fontSize: 14, lineHeight: 20, color: stride.muted },
});
