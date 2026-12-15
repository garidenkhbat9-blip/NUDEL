import { buildCharacter } from './model.mjs';
import { PROCEDURAL_PROFILE, validateManifest, validateSelection, validateProceduralConfig } from './catalog.mjs';

/** Builds any validated catalog identity with the original engine, including future IDs.
 * Only use verified model bytes from catalogClient.selection(). No remote code execution.
 */
export function createCatalogCharacter(manifest, selection, config) {
  validateManifest(manifest); validateSelection(selection, manifest); validateProceduralConfig(config);
  if (manifest.engineProfile !== PROCEDURAL_PROFILE || config.id !== manifest.characterId) throw new TypeError('Incompatible character model');
  const outfit = manifest.outfits.find(entry => entry.outfitId === selection.outfitId);
  const rig = buildCharacter({ ...config });
  let disposed = false;
  return {
    root: rig.root,
    update(deltaSeconds, animationId) {
      if (disposed) throw new Error('Character already disposed');
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0 || !outfit.animations.some(animation => animation.animationId === animationId)) throw new TypeError('Invalid character update');
      rig.update(deltaSeconds, animationId);
    },
    dispose() { if (!disposed) { disposed = true; rig.dispose(); } },
  };
}
