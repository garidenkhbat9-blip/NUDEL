import { createCatalogClient } from '../../packages/runub-characters/src/catalog-client.mjs';
import { createCatalogSelection, validateSelection, validateModelConfig, VOXEL_PROFILE } from '../../packages/runub-characters/src/catalog.mjs';

export function createByteCache(limit = 2 * 1024 * 1024) {
  const values = new Map(); let size = 0;
  return {
    async get(key) { const bytes = values.get(key); if (bytes) { values.delete(key); values.set(key, bytes); } return bytes; },
    async put(key, bytes) {
      if (bytes.length > limit) return;
      size -= values.get(key)?.length ?? 0; values.delete(key);
      values.set(key, bytes); size += bytes.length;
      while (size > limit) { const first = values.keys().next().value; size -= values.get(first).length; values.delete(first); }
    },
    get byteLength() { return size; },
  };
}

/** Inject a future trusted HTTP transport here, without changing the screen. */
export function createShowroomRepository({ read, sha256, cache = createByteCache() }) {
  const client = createCatalogClient({ read, sha256, cache, supportedProfiles: [VOXEL_PROFILE] });
  return {
    client,
    async discover() {
      const snapshot = await client.refresh('stable'), entries = [], seen = new Set();
      for (let index = 0; index < snapshot.catalog.pages.length; index++) {
        for (const entry of (await client.page(snapshot.catalog, index)).characters) {
          if (seen.has(entry.characterId)) throw new Error('Duplicate runner identity');
          seen.add(entry.characterId); entries.push(entry);
        }
      }
      if (entries.length !== snapshot.catalog.characterCount) throw new Error('Incomplete character collection');
      return { snapshot, entries };
    },
    async load(entry, outfitId) {
      const manifest = await client.manifest(entry);
      const selection = createCatalogSelection(entry, manifest, outfitId);
      const { modelBytes } = await client.selection(selection);
      const config = validateModelConfig(JSON.parse(new TextDecoder().decode(modelBytes)), manifest.engineProfile);
      if (config.id !== entry.characterId || config.name !== entry.name) throw new Error('Runner configuration mismatch');
      return { manifest, selection, config };
    },
    async restore(saved, entries) {
      const entry = entries.find(item => item.characterId === saved.selection.characterId);
      if (!entry || entry.assetVersion !== saved.selection.assetVersion || entry.manifest.sha256 !== saved.selection.manifest.sha256) throw new Error('Your saved runner has changed or left this collection. Choose a runner to equip.');
      const loaded = await this.load(entry, saved.selection.outfitId);
      validateSelection(saved.selection, loaded.manifest);
      return loaded;
    },
    async thumbnail(entry) {
      const bytes = await client.asset(entry.thumbnail);
      let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
      return `data:image/png;base64,${btoa(binary)}`;
    },
  };
}

export function packagedTransport(snapshot) {
  return async (path, { maxBytes }) => {
    let bytes;
    if (path === 'channels/stable.json') bytes = new TextEncoder().encode(JSON.stringify(snapshot.pointer));
    else {
      const object = snapshot.objects[path];
      if (!object) throw new Error('This character asset is not available offline');
      bytes = object.encoding === 'utf8' ? new TextEncoder().encode(object.data) : Uint8Array.from(atob(object.data), character => character.charCodeAt(0));
    }
    if (bytes.length > maxBytes) throw new Error('Character asset exceeds its byte limit');
    return bytes;
  };
}
