// Adapter for trusted Worker R2 bindings. No account/API credentials in this module.
import { ensure } from './policy.mjs';
function keyCheck(key) { ensure(typeof key === 'string' && /^[a-z0-9][a-z0-9./-]{0,250}$/.test(key) && !key.includes('..') && !key.includes('//'), 'INVALID_KEY', 'Invalid R2 key'); }
export class R2Store {
  constructor(binding) { ensure(binding && typeof binding.get === 'function' && typeof binding.put === 'function', 'R2_NOT_CONFIGURED', 'Isolated R2 binding is required', 503); this.binding = binding; }
  async get(key) {
    keyCheck(key); const result = await this.binding.get(key);
    if (!result) return null;
    ensure(result.size <= 512 * 1024, 'OBJECT_TOO_LARGE', 'Stored object exceeds server limits');
    return { bytes: Buffer.from(await result.arrayBuffer()), etag: result.etag };
  }
  async cas(key, expectedEtag, bytes) {
    keyCheck(key);
    const result = await this.binding.put(key, bytes, { onlyIf: expectedEtag === null
      ? new Headers({ 'If-None-Match': '*' }) : { etagMatches: expectedEtag },
      httpMetadata: { contentType: key.endsWith('.png') ? 'image/png' : key.endsWith('.glb') ? 'model/gltf-binary' : 'application/json',
        cacheControl: key.startsWith('objects/') ? 'public, max-age=31536000, immutable' : 'no-store' } });
    return result !== null;
  }
  async putIfAbsent(key, bytes) { return this.cas(key, null, bytes); }
}
