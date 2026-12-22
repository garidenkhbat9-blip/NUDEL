// Local release planner only. There is deliberately no Cloudflare SDK or upload method.
import { createHash } from 'node:crypto';
import { PROCEDURAL_PROFILE, validateProceduralConfig, validateModelConfig, validateManifest, validatePage, validateCatalog, validateChannel } from '../../packages/runub-characters/src/catalog.mjs';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sorted = value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
export const encodeJson = value => Buffer.from(JSON.stringify(sorted(value)) + '\n');

export function inspectStaticGlb(bytes) {
  if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Invalid GLB header');
  const length = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || 20 + length > bytes.length) throw new Error('Invalid GLB JSON chunk');
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
  if (json.asset?.version !== '2.0' || (json.animations?.length ?? 0) > 0) throw new Error('Expected a static glTF 2.0 preview');
  if ((json.buffers ?? []).some(buffer => buffer.uri) || (json.images ?? []).some(image => image.uri) || (json.extensionsRequired?.length ?? 0) > 0) throw new Error('Preview must be self-contained and require no extensions');
  return json;
}

/** Authoring data may have any valid new ID. Only the engine's feature vocabulary is fixed. */
export function prepareCharacterRelease({ characters, costumes, thumbnails, staticPreviews, releaseId, generation = 1, channel = 'preview' }) {
  if (!Array.isArray(characters) || !characters.length || new Set(characters.map(character => character.id)).size !== characters.length) throw new Error('Empty or duplicate authoring identities');
  const objects = new Map();
  function asset(bytes, mediaType) {
    const hash = sha256(bytes);
    const extension = { 'application/json': 'json', 'image/png': 'png', 'model/gltf-binary': 'glb' }[mediaType];
    const ref = { path: `objects/${hash}.${extension}`, sha256: hash, bytes: bytes.length, mediaType };
    objects.set(ref.path, { ref, bytes }); return ref;
  }
  const jsonAsset = value => asset(encodeJson(value), 'application/json');
  const summaries = [];
  for (const config of characters) {
    validateProceduralConfig(config);
    const png = thumbnails.get(config.id), glb = staticPreviews.get(config.id);
    if (!png || png.length < 24 || !png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
        png.readUInt32BE(16) > 2048 || png.readUInt32BE(20) > 2048 || !png.readUInt32BE(16) || !png.readUInt32BE(20)) throw new Error(`Missing/invalid thumbnail: ${config.id}`);
    if (!glb) throw new Error(`Missing static preview: ${config.id}`);
    inspectStaticGlb(glb);
    const thumbnail = asset(png, 'image/png');
    const outfits = costumes.map(costume => {
      const appearance = validateProceduralConfig({ ...config, costume });
      return { outfitId: costume, name: costume, model: jsonAsset(appearance),
        ...(costume === config.costume ? { staticPreview: asset(glb, 'model/gltf-binary') } : {}),
        animations: ['idle', 'walk', 'run', 'celebrate'].map(animationId => ({ animationId, clip: null, loop: true })),
      };
    });
    const content = { schemaVersion: 2, characterId: config.id, name: config.name, thumbnail,
      engineProfile: PROCEDURAL_PROFILE, defaultOutfitId: config.costume, outfits };
    const assetVersion = sha256(encodeJson(content));
    const manifest = validateManifest({ ...content, assetVersion });
    summaries.push({ characterId: config.id, name: config.name, assetVersion, thumbnail, manifest: jsonAsset(manifest) });
  }
  // Deterministic order and bounded pages: models are never fetched to display a roster.
  summaries.sort((a, b) => a.characterId < b.characterId ? -1 : a.characterId > b.characterId ? 1 : 0);
  const pages = [];
  for (let i = 0; i < summaries.length; i += 100) pages.push(jsonAsset(validatePage({ schemaVersion: 2, characters: summaries.slice(i, i + 100) })));
  const catalog = validateCatalog({ schemaVersion: 2, releaseId, characterCount: summaries.length, pages });
  const pointer = validateChannel({ schemaVersion: 2, channel, generation, catalog: jsonAsset(catalog) });
  const result = { objects, pointer, catalog, summaries };
  validateReleaseGraph(result);
  return result;
}

/** All release references must exist with exactly the bytes promised by their hashes. */
export function validateReleaseGraph({ objects, pointer }) {
  validateChannel(pointer);
  const read = ref => {
    const object = objects.get(ref.path);
    if (!object || object.bytes.length !== ref.bytes || sha256(object.bytes) !== ref.sha256) throw new Error(`Missing/corrupt release object: ${ref.path}`);
    return object.bytes;
  };
  const json = ref => JSON.parse(read(ref));
  const catalog = validateCatalog(json(pointer.catalog)), ids = new Set();
  for (const pageRef of catalog.pages) for (const entry of validatePage(json(pageRef)).characters) {
    if (ids.has(entry.characterId)) throw new Error('Duplicate identity across pages');
    ids.add(entry.characterId); read(entry.thumbnail);
    const manifest = validateManifest(json(entry.manifest));
    const { assetVersion, ...content } = manifest;
    if (assetVersion !== sha256(encodeJson(content)) || assetVersion !== entry.assetVersion ||
        manifest.characterId !== entry.characterId || manifest.name !== entry.name ||
        manifest.thumbnail.sha256 !== entry.thumbnail.sha256) throw new Error('Inconsistent character release');
    for (const outfit of manifest.outfits) {
      const config = validateModelConfig(json(outfit.model), manifest.engineProfile);
      if (config.id !== entry.characterId) throw new Error('Wrong character configuration');
      if (outfit.staticPreview) inspectStaticGlb(read(outfit.staticPreview));
    }
  }
  if (ids.size !== catalog.characterCount) throw new Error('Incorrect catalog count');
}
