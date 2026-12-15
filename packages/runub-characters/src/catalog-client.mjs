import { validateAssetRef, validateChannel, validateCatalog, validatePage, validateManifest, validateSelection } from './catalog.mjs';

/** Portable data-only prototype. Host supplies bounded transport, SHA-256 and byte cache.
 * read(path, {maxBytes, cache}) must enforce size while streaming, timeout and same-origin redirects.
 * No platform storage, network credentials, renderer or character list is imported here.
 */
export function createCatalogClient({ read, sha256, cache, supportedProfiles, decodeJson }) {
  const pending = new Map();
  const lastGood = new Map(), refreshSequence = new Map();
  const clone = value => JSON.parse(JSON.stringify(value));
  const decode = decodeJson ?? (bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  async function verified(ref) {
    validateAssetRef(ref);
    const pendingKey = `${ref.path}:${ref.bytes}:${ref.mediaType}`;
    if (pending.has(pendingKey)) return pending.get(pendingKey);
    const job = (async () => {
      const valid = async bytes => bytes instanceof Uint8Array && bytes.byteLength === ref.bytes && await sha256(bytes) === ref.sha256;
      let bytes;
      try { bytes = await cache?.get(ref.path); } catch { /* Cache failure is not a network failure. */ }
      if (await valid(bytes)) return bytes;
      bytes = await read(ref.path, { maxBytes: ref.bytes, cache: 'immutable' });
      if (!await valid(bytes)) throw new Error(`Asset integrity failure: ${ref.path}`);
      try { await cache?.put(ref.path, bytes.slice()); } catch { /* Storage quota must not break a valid download. */ }
      return bytes;
    })();
    pending.set(pendingKey, job);
    try { return await job; } finally { pending.delete(pendingKey); }
  }
  async function json(ref, validator) {
    validateAssetRef(ref, 'application/json');
    if (ref.bytes > 512 * 1024) throw new Error('JSON document exceeds 512 KiB');
    return validator(decode(await verified(ref)));
  }
  return {
    async refresh(channel = 'stable') {
      if (!['stable', 'preview'].includes(channel)) throw new TypeError('Unknown channel');
      const sequence = (refreshSequence.get(channel) ?? 0) + 1;
      refreshSequence.set(channel, sequence);
      try {
        const bytes = await read(`channels/${channel}.json`, { maxBytes: 4096, cache: 'no-store' });
        if (!(bytes instanceof Uint8Array) || bytes.byteLength > 4096) throw new Error('Invalid channel response');
        const pointer = validateChannel(decode(bytes));
        if (pointer.channel !== channel) throw new Error('Wrong channel response');
        const previous = lastGood.get(channel)?.pointer;
        if (previous && (pointer.generation < previous.generation ||
            (pointer.generation === previous.generation && pointer.catalog.sha256 !== previous.catalog.sha256))) throw new Error('Stale or conflicting channel generation');
        const catalog = await json(pointer.catalog, validateCatalog);
        const result = { pointer, catalog, stale: false };
        if (sequence !== refreshSequence.get(channel)) throw new Error('Superseded catalog request');
        lastGood.set(channel, clone(result));
        return clone(result);
      } catch (error) {
        if (lastGood.has(channel)) return { ...clone(lastGood.get(channel)), stale: true, error: String(error.message) };
        throw error;
      }
    },
    // Host may persist the last successful pointer separately for a cold offline start.
    // Cached immutable bytes are still hash-checked. Call before starting refreshes.
    async restore(pointer) {
      validateChannel(pointer);
      const catalog = await json(pointer.catalog, validateCatalog);
      const result = { pointer: clone(pointer), catalog, stale: true };
      lastGood.set(pointer.channel, clone(result));
      return clone(result);
    },
    async page(catalog, index) {
      validateCatalog(catalog);
      if (!Number.isInteger(index) || !catalog.pages[index]) throw new RangeError('Unknown catalog page');
      return json(catalog.pages[index], validatePage);
    },
    async manifest(entry) {
      validateAssetRef(entry.thumbnail, 'image/png');
      const manifest = await json(entry.manifest, validateManifest);
      if (entry.characterId !== manifest.characterId || entry.assetVersion !== manifest.assetVersion || entry.name !== manifest.name ||
          ['path', 'sha256', 'bytes', 'mediaType'].some(key => entry.thumbnail[key] !== manifest.thumbnail[key])) throw new Error('Catalog/manifest mismatch');
      if (!supportedProfiles.includes(manifest.engineProfile)) throw new Error(`Unsupported engine profile: ${manifest.engineProfile}`);
      return manifest;
    },
    async selection(selection) {
      const manifest = await json(selection.manifest, validateManifest);
      validateSelection(selection, manifest);
      if (!supportedProfiles.includes(manifest.engineProfile)) throw new Error(`Unsupported engine profile: ${manifest.engineProfile}`);
      const outfit = manifest.outfits.find(entry => entry.outfitId === selection.outfitId);
      return { manifest, modelBytes: await verified(outfit.model) };
    },
    asset: verified,
  };
}
