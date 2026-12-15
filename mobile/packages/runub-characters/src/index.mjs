// Legacy Step 1 fixture API. New clients discover characters through ./catalog-client.
import { presets, options } from './characters.mjs';

export const CATALOG_VERSION = 'runub-originals-v1';
export const CHARACTER_IDS = Object.freeze(presets.map(preset => preset.id));
export const OUTFIT_IDS = Object.freeze([...options.costume]);
export const ANIMATION_IDS = Object.freeze(['idle', 'walk', 'run', 'celebrate']);
export const characters = Object.freeze(presets.map(preset => Object.freeze({
  characterId: preset.id, name: preset.name, defaultOutfitId: preset.costume,
  appearance: Object.freeze({ ...preset }),
})));

/** Strict, transport-independent v1 state. Unknown fields/versions/IDs are rejected. */
export function parseCharacterState(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const keys = ['schemaVersion', 'catalogVersion', 'characterId', 'outfitId', 'animation'];
  if (Object.keys(candidate).length !== keys.length || !keys.every(key => Object.hasOwn(candidate, key))) return null;
  if (candidate.schemaVersion !== 1 || candidate.catalogVersion !== CATALOG_VERSION ||
      !CHARACTER_IDS.includes(candidate.characterId) || !OUTFIT_IDS.includes(candidate.outfitId) ||
      !ANIMATION_IDS.includes(candidate.animation)) return null;
  return Object.freeze(Object.fromEntries(keys.map(key => [key, candidate[key]])));
}

export function createCharacterState(characterId, animation = 'idle', outfitId) {
  const character = characters.find(entry => entry.characterId === characterId);
  const state = parseCharacterState({ schemaVersion: 1, catalogVersion: CATALOG_VERSION,
    characterId, outfitId: outfitId ?? character?.defaultOutfitId, animation });
  if (!state) throw new TypeError('Unsupported character, outfit or animation');
  return state;
}

/** Outfit is the original costume silhouette; all other preset features stay intact. */
export function resolveAppearance(candidate) {
  const state = parseCharacterState(candidate);
  if (!state) throw new TypeError('Invalid character state');
  const character = characters.find(entry => entry.characterId === state.characterId);
  return { ...character.appearance, costume: state.outfitId };
}

// No DOM, Three.js, storage, GPS or message listener imports in this entry point.
