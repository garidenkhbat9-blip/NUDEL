// Version 2: data contracts for remote discovery. No bundled roster or Three.js.
export const CATALOG_SCHEMA_VERSION = 2;
export const PROCEDURAL_PROFILE = 'runub-procedural-v1';
export const GLB_PROFILE = 'gltf2-animation-v1';
/** NUDEL's own voxel runners: the viewer owns their geometry, the catalog names one by ID and look. */
export const VOXEL_PROFILE = 'nudel-voxel-v1';
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value, required, optional = []) => object(value) &&
  required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => [...required, ...optional].includes(key));
const name = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
const unique = (values, key) => new Set(values.map(value => value[key])).size === values.length;
const fail = message => { throw new TypeError(message); };
const requireValue = (condition, message) => { if (!condition) fail(message); };

export function validateAssetRef(ref, mediaType) {
  requireValue(exact(ref, ['path', 'sha256', 'bytes', 'mediaType']), 'Invalid asset reference');
  const extensions = { 'application/json': 'json', 'image/png': 'png', 'model/gltf-binary': 'glb' };
  requireValue(digest(ref.sha256) && Object.hasOwn(extensions, ref.mediaType) &&
    ref.path === `objects/${ref.sha256}.${extensions[ref.mediaType]}` &&
    Number.isSafeInteger(ref.bytes) && ref.bytes > 0 && ref.bytes <= 32 * 1024 * 1024 &&
    (!mediaType || ref.mediaType === mediaType), 'Invalid asset hash, path, size or media type');
  return ref;
}

export function validateChannel(channel) {
  requireValue(exact(channel, ['schemaVersion', 'channel', 'generation', 'catalog']) && channel.schemaVersion === 2 &&
    ['stable', 'preview'].includes(channel.channel) && Number.isSafeInteger(channel.generation) && channel.generation > 0, 'Unsupported channel');
  validateAssetRef(channel.catalog, 'application/json');
  return channel;
}

export function validateCatalog(catalog) {
  requireValue(exact(catalog, ['schemaVersion', 'releaseId', 'characterCount', 'pages']) && catalog.schemaVersion === 2 && id(catalog.releaseId) &&
    Number.isSafeInteger(catalog.characterCount) && catalog.characterCount > 0 && catalog.characterCount <= 100000 &&
    Array.isArray(catalog.pages) && catalog.pages.length > 0 && catalog.pages.length <= 1000, 'Unsupported catalog');
  for (const ref of catalog.pages) validateAssetRef(ref, 'application/json');
  requireValue(unique(catalog.pages, 'path'), 'Duplicate catalog page');
  return catalog;
}

export function validatePage(page) {
  requireValue(exact(page, ['schemaVersion', 'characters']) && page.schemaVersion === 2 &&
    Array.isArray(page.characters) && page.characters.length > 0 && page.characters.length <= 100, 'Invalid catalog page');
  for (const entry of page.characters) {
    requireValue(exact(entry, ['characterId', 'name', 'assetVersion', 'thumbnail', 'manifest']) &&
      id(entry.characterId) && name(entry.name) && digest(entry.assetVersion), 'Invalid character summary');
    validateAssetRef(entry.thumbnail, 'image/png'); validateAssetRef(entry.manifest, 'application/json');
  }
  requireValue(unique(page.characters, 'characterId'), 'Duplicate character ID');
  return page;
}

export function validateManifest(manifest) {
  requireValue(exact(manifest, ['schemaVersion', 'characterId', 'name', 'assetVersion', 'thumbnail', 'engineProfile', 'defaultOutfitId', 'outfits']) &&
    manifest.schemaVersion === 2 && id(manifest.characterId) && name(manifest.name) && digest(manifest.assetVersion) &&
    [PROCEDURAL_PROFILE, GLB_PROFILE, VOXEL_PROFILE].includes(manifest.engineProfile) && id(manifest.defaultOutfitId) &&
    Array.isArray(manifest.outfits) && manifest.outfits.length > 0 && manifest.outfits.length <= 64, 'Unsupported character manifest');
  validateAssetRef(manifest.thumbnail, 'image/png');
  const builtIn = manifest.engineProfile !== GLB_PROFILE;
  for (const outfit of manifest.outfits) {
    requireValue(exact(outfit, ['outfitId', 'name', 'model', 'animations'], ['staticPreview']) && id(outfit.outfitId) && name(outfit.name) &&
      Array.isArray(outfit.animations) && outfit.animations.length > 0 && outfit.animations.length <= 32, 'Invalid outfit');
    validateAssetRef(outfit.model, builtIn ? 'application/json' : 'model/gltf-binary');
    if (outfit.staticPreview) validateAssetRef(outfit.staticPreview, 'model/gltf-binary');
    for (const animation of outfit.animations) {
      requireValue(exact(animation, ['animationId', 'clip', 'loop']) && id(animation.animationId) && typeof animation.loop === 'boolean' &&
        (builtIn ? animation.clip === null : name(animation.clip)), 'Invalid animation descriptor');
      if (builtIn) requireValue(['idle', 'walk', 'run', 'celebrate'].includes(animation.animationId), 'Unsupported procedural animation');
    }
    requireValue(unique(outfit.animations, 'animationId'), 'Duplicate animation ID');
    requireValue(outfit.animations.some(animation => animation.animationId === 'idle'), 'An idle animation is required');
  }
  requireValue(unique(manifest.outfits, 'outfitId') && manifest.outfits.some(outfit => outfit.outfitId === manifest.defaultOutfitId), 'Invalid default or duplicate outfit');
  return manifest;
}

export function validateSelection(selection, manifest) {
  validateManifest(manifest);
  requireValue(exact(selection, ['schemaVersion', 'characterId', 'assetVersion', 'manifest', 'outfitId', 'animationId']) &&
    selection.schemaVersion === 2 && selection.characterId === manifest.characterId && selection.assetVersion === manifest.assetVersion, 'Selection version mismatch');
  validateAssetRef(selection.manifest, 'application/json');
  const outfit = manifest.outfits.find(entry => entry.outfitId === selection.outfitId);
  requireValue(outfit && outfit.animations.some(animation => animation.animationId === selection.animationId), 'Unavailable outfit or animation');
  return selection;
}

export function createCatalogSelection(entry, manifest, outfitId = manifest.defaultOutfitId, animationId = 'idle') {
  requireValue(entry.characterId === manifest.characterId && entry.assetVersion === manifest.assetVersion, 'Catalog/manifest mismatch');
  return validateSelection({ schemaVersion: 2, characterId: entry.characterId, assetVersion: entry.assetVersion,
    manifest: { ...entry.manifest }, outfitId, animationId }, manifest);
}

// Configuration vocabulary is an engine capability, not a character roster.
const choices = {
  costume: ['runner', 'hoodie', 'armor', 'jacket', 'suit', 'ninja', 'skirt', 'captain'],
  headwear: ['none', 'cap', 'beanie', 'helmet', 'bunny', 'cat', 'fox', 'robot', 'crown', 'headband', 'sun'],
  hair: ['none', 'short', 'spiky', 'bob', 'swept', 'puff', 'buns', 'ponytail'],
  face: ['smile', 'cool', 'sleepy', 'happy', 'wink', 'wow'],
  accessory: ['none', 'headphones', 'glasses', 'visor', 'scarf', 'cape', 'tail', 'wings'],
};
export function validateProceduralConfig(config) {
  const colors = ['shirt', 'pants', 'shoes', 'skin', 'hairColor', 'accent'];
  requireValue(exact(config, ['id', 'name', 'emoji', 'tagline', ...colors, ...Object.keys(choices), 'backpack', 'headScale', 'bodyScale', 'legScale']) &&
    id(config.id) && name(config.name) && typeof config.emoji === 'string' && config.emoji.length <= 32 &&
    typeof config.tagline === 'string' && config.tagline.length <= 100 && typeof config.backpack === 'boolean', 'Invalid procedural configuration');
  for (const key of colors) requireValue(typeof config[key] === 'string' && /^#[a-f0-9]{6}$/i.test(config[key]), `Invalid color: ${key}`);
  for (const [key, values] of Object.entries(choices)) requireValue(values.includes(config[key]), `Unsupported feature: ${key}`);
  for (const [key, max] of [['headScale', 1.3], ['bodyScale', 1.4], ['legScale', 1.3]]) {
    requireValue(Number.isFinite(config[key]) && config[key] >= .8 && config[key] <= max, `Invalid proportion: ${key}`);
  }
  return config;
}

export function validateVoxelConfig(config) {
  requireValue(exact(config, ['id', 'name', 'look']) && id(config.id) && name(config.name) &&
    Number.isSafeInteger(config.look) && config.look >= 0 && config.look < 64, 'Invalid voxel configuration');
  return config;
}
/** The configuration format belongs to the manifest's engine profile. */
export function validateModelConfig(config, engineProfile) {
  return engineProfile === VOXEL_PROFILE ? validateVoxelConfig(config) : validateProceduralConfig(config);
}
