import { buildCharacter } from './model.mjs';
import { ANIMATION_IDS, resolveAppearance } from './index.mjs';

/** Host owns scene, lighting, frame scheduling, orientation and disposal. */
export function createCharacter(candidate) {
  const rig = buildCharacter(resolveAppearance(candidate));
  let disposed = false;
  return {
    root: rig.root,
    update(deltaSeconds, animation) {
      if (disposed) throw new Error('Character already disposed');
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0 || !ANIMATION_IDS.includes(animation)) {
        throw new TypeError('Expected nonnegative finite seconds and a supported animation');
      }
      rig.update(deltaSeconds, animation);
    },
    dispose() { if (!disposed) { disposed = true; rig.dispose(); } },
  };
}
