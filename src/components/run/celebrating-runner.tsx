import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useEquippedRunner } from '@/characters/equipped';
import type { LoadedRunner } from '@/characters/repository.mjs';
import { RunnerViewer } from '@/components/runner/runner-viewer';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScreenActive } from '@/hooks/use-screen-active';
import { palette } from '@/theme/tokens';

const ignoreSwipe = () => undefined;
const ignoreApplied = () => undefined;

/** The equipped runner's Celebrate animation. Renders nothing until a runner is equipped and loaded. */
export function CelebratingRunner({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  const { saved, name } = useEquippedRunner();
  const active = useScreenActive();
  const reduced = useReducedMotion();
  const [runner, setRunner] = useState<LoadedRunner | null>(null);

  useEffect(() => {
    if (!saved) return;
    let cancelled = false;
    void (async () => {
      // The packaged catalog is heavy; load it only when there is a runner to show.
      const { getCharacterRepository } = await import('@/characters/catalog');
      const repository = getCharacterRepository();
      const { entries } = await repository.discover();
      const loaded = await repository.restore(saved, entries);
      if (!cancelled) setRunner(loaded);
    })().catch(() => { /* No celebration rather than an invented runner. */ });
    return () => { cancelled = true; };
  }, [saved]);

  if (!saved || !runner) return null;
  return <View accessible accessibilityLabel={name ? `${name}: ${label}` : label} style={[styles.frame, style]}>
    <RunnerViewer
      runner={runner}
      animation="celebrate"
      active={active}
      reducedMotion={reduced}
      onApplied={ignoreApplied}
      onSwipe={ignoreSwipe}
    />
  </View>;
}

const styles = StyleSheet.create({
  frame: { height: 220, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: palette.nightLine },
});
