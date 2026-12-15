// Server/local tooling only. Never import publishing tools into Expo or map clients.
import { validateAssetRef, validateCatalog, validatePage, validateManifest, validateProceduralConfig, PROCEDURAL_PROFILE } from '../../packages/runub-characters/src/catalog.mjs';
import { sha256, encodeJson, inspectStaticGlb } from '../../scripts/lib/character-release.mjs';

export const POLICY_VERSION = 'procedural-mobile-v1';
export const LIMITS = Object.freeze({ jsonBytes: 128 * 1024, configBytes: 2048, thumbnailBytes: 32 * 1024,
  thumbnailSide: 256, staticGlbBytes: 64 * 1024, objects: 20000 });
export class PublishError extends Error {
  constructor(code, message, status = 400) { super(message); this.name = 'PublishError'; this.code = code; this.status = status; }
}
export const ensure = (condition, code, message, status) => { if (!condition) throw new PublishError(code, message, status); };
export function authorize(principal, role) {
  ensure(principal && typeof principal.id === 'string' && /^[a-zA-Z0-9@._-]{1,100}$/.test(principal.id) &&
    Array.isArray(principal.roles) && principal.roles.includes(role), 'UNAUTHORIZED', `A trusted ${role} identity is required`, 403);
}
export function verifyAsset(ref, bytes) {
  validateAssetRef(ref);
  ensure(bytes instanceof Uint8Array && bytes.byteLength === ref.bytes && sha256(bytes) === ref.sha256, 'INTEGRITY', `Asset integrity failed: ${ref.path}`);
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ref.mediaType === 'image/png') {
    ensure(data.length <= LIMITS.thumbnailBytes && data.length >= 33 && data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      data.toString('ascii', 12, 16) === 'IHDR' && data.readUInt32BE(16) > 0 && data.readUInt32BE(20) > 0 &&
      data.readUInt32BE(16) <= LIMITS.thumbnailSide && data.readUInt32BE(20) <= LIMITS.thumbnailSide, 'THUMBNAIL_BUDGET', 'Thumbnail must be a PNG no larger than 256px / 32 KiB');
    // Check every PNG chunk and CRC, rejecting truncated or damaged thumbnails.
    let offset = 8, ended = false;
    while (offset < data.length) {
      ensure(offset + 12 <= data.length, 'PNG_INVALID', 'Truncated PNG chunk');
      const length = data.readUInt32BE(offset), end = offset + 12 + length;
      ensure(end <= data.length, 'PNG_INVALID', 'Truncated PNG data');
      let crc = 0xffffffff;
      for (const byte of data.subarray(offset + 4, end - 4)) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      ensure(((crc ^ 0xffffffff) >>> 0) === data.readUInt32BE(end - 4), 'PNG_INVALID', 'PNG checksum failed');
      if (data.toString('ascii', offset + 4, offset + 8) === 'IEND') { ensure(length === 0 && end === data.length, 'PNG_INVALID', 'Invalid PNG ending'); ended = true; }
      offset = end;
    }
    ensure(ended, 'PNG_INVALID', 'PNG has no end chunk');
  } else if (ref.mediaType === 'model/gltf-binary') {
    ensure(data.length <= LIMITS.staticGlbBytes, 'MODEL_BUDGET', 'Only small static GLB previews are supported');
    let gltf;
    try { gltf = inspectStaticGlb(data); } catch { throw new PublishError('GLB_UNSUPPORTED', 'Animated, external or malformed GLBs cannot be published'); }
    ensure(!(gltf.images?.length) && !(gltf.textures?.length) && !(gltf.skins?.length) && gltf.meshes?.length > 0, 'GLB_UNSUPPORTED', 'Only texture-free static procedural previews are supported');
    const jsonEnd = 20 + data.readUInt32LE(12);
    ensure(jsonEnd % 4 === 0 && jsonEnd + 8 <= data.length && data.readUInt32LE(jsonEnd + 4) === 0x004e4942 &&
      jsonEnd + 8 + data.readUInt32LE(jsonEnd) === data.length && gltf.buffers?.length === 1 &&
      gltf.buffers[0].byteLength <= data.readUInt32LE(jsonEnd), 'GLB_INVALID', 'Invalid embedded binary buffer');
    for (const view of gltf.bufferViews ?? []) ensure(view.buffer === 0 && Number.isSafeInteger(view.byteLength) && view.byteLength > 0 &&
      Number.isSafeInteger(view.byteOffset ?? 0) && (view.byteOffset ?? 0) >= 0 && (view.byteOffset ?? 0) + view.byteLength <= gltf.buffers[0].byteLength,
    'GLB_INVALID', 'Buffer view exceeds binary data');
    for (const accessor of gltf.accessors ?? []) {
      const view = gltf.bufferViews?.[accessor.bufferView], components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[accessor.type];
      const width = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[accessor.componentType];
      ensure(view && components && width && !accessor.sparse && Number.isSafeInteger(accessor.count) && accessor.count > 0 &&
        (accessor.byteOffset ?? 0) >= 0 && (accessor.byteOffset ?? 0) + (accessor.count - 1) * (view.byteStride ?? components * width) + components * width <= view.byteLength,
      'GLB_INVALID', 'Invalid accessor bounds');
    }
  } else {
    ensure(data.length <= LIMITS.jsonBytes, 'JSON_BUDGET', 'JSON exceeds publishing budget');
    try { JSON.parse(data.toString('utf8')); } catch { throw new PublishError('JSON_INVALID', 'Malformed JSON asset'); }
  }
}

/** Walk one immutable graph. Only data is loaded, never simultaneous Three.js models. */
export async function validatePublishedGraph(catalogRef, read) {
  const assets = new Map(), summaries = [], ids = new Set(); let outfits = 0;
  async function bytes(ref) {
    validateAssetRef(ref);
    if (assets.has(ref.path)) {
      ensure(encodeJson(assets.get(ref.path).ref).equals(encodeJson(ref)), 'REFERENCE_CONFLICT', 'Conflicting asset metadata');
      return assets.get(ref.path).bytes;
    }
    ensure(assets.size < LIMITS.objects, 'RELEASE_BUDGET', 'Release object budget exceeded');
    const value = await read(ref.path);
    ensure(value, 'MISSING_ASSET', `Missing required asset: ${ref.path}`);
    verifyAsset(ref, value); assets.set(ref.path, { ref, bytes: Buffer.from(value) }); return value;
  }
  async function json(ref, validator) {
    validateAssetRef(ref, 'application/json');
    return validator(JSON.parse(Buffer.from(await bytes(ref)).toString('utf8')));
  }
  const catalog = await json(catalogRef, validateCatalog);
  for (const page of catalog.pages) for (const entry of (await json(page, validatePage)).characters) {
    ensure(!ids.has(entry.characterId), 'DUPLICATE_ID', 'Duplicate character across discovery pages'); ids.add(entry.characterId);
    const manifest = await json(entry.manifest, validateManifest);
    const { assetVersion, ...content } = manifest;
    ensure(manifest.engineProfile === PROCEDURAL_PROFILE, 'UNSUPPORTED_PROFILE', 'Experimental animated GLBs are not a supported publishing profile');
    ensure(assetVersion === sha256(encodeJson(content)) && assetVersion === entry.assetVersion && manifest.characterId === entry.characterId &&
      manifest.name === entry.name && encodeJson(manifest.thumbnail).equals(encodeJson(entry.thumbnail)), 'MANIFEST_MISMATCH', 'Catalog and manifest disagree');
    await bytes(entry.thumbnail);
    for (const outfit of manifest.outfits) {
      outfits++;
      ensure(outfit.model.bytes <= LIMITS.configBytes, 'CONFIG_BUDGET', 'Procedural model configuration is too large');
      const config = await json(outfit.model, validateProceduralConfig);
      ensure(config.id === entry.characterId && config.name === entry.name, 'MODEL_MISMATCH', 'Configuration belongs to a different character');
      ensure(encodeJson(outfit.animations.map(a => a.animationId).sort()).equals(encodeJson(['celebrate', 'idle', 'run', 'walk'])) &&
        outfit.animations.every(a => a.clip === null && a.loop), 'ANIMATION_MISMATCH', 'All four original procedural motions are required');
      if (outfit.staticPreview) await bytes(outfit.staticPreview);
    }
    summaries.push(entry);
  }
  ensure(ids.size === catalog.characterCount, 'CATALOG_COUNT', 'Catalog count differs from its entries');
  const report = { policyVersion: POLICY_VERSION, catalogSha256: catalogRef.sha256, characters: ids.size, outfits,
    objects: assets.size, bytes: [...assets.values()].reduce((sum, item) => sum + item.bytes.length, 0),
    engineProfile: PROCEDURAL_PROFILE, rendering: 'one-active-character', animatedGlbs: 0 };
  return { catalog, summaries, assets, report, validationDigest: sha256(encodeJson(report)) };
}
