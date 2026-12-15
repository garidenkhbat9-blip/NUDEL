import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { sha256 } from '../../scripts/lib/character-release.mjs';
import { ensure } from './policy.mjs';

export function validateKey(key) {
  ensure(typeof key === 'string' && /^[a-z0-9][a-z0-9./-]{0,250}$/.test(key) && !key.includes('..') && !key.includes('//'), 'INVALID_KEY', 'Invalid storage key');
}
export class FileStore {
  constructor(root) { this.root = path.resolve(root); }
  file(key) { validateKey(key); const file = path.resolve(this.root, key); ensure(file.startsWith(this.root + path.sep), 'INVALID_KEY', 'Storage path escaped its root'); return file; }
  async get(key) {
    try { const bytes = await fs.readFile(this.file(key)); return { bytes, etag: sha256(bytes) }; }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  async locked(key, run) {
    const directory = path.join(this.root, '.locks'); await fs.mkdir(directory, { recursive: true });
    const lock = path.join(directory, sha256(Buffer.from(key)) + '.lock');
    let handle;
    for (let attempt = 0; attempt < 200; attempt++) {
      try { handle = await fs.open(lock, 'wx'); break; }
      catch (error) { if (error.code !== 'EEXIST') throw error; await new Promise(resolve => setTimeout(resolve, 25)); }
    }
    ensure(handle, 'STORE_BUSY', 'Storage is locked; retry, or inspect a crashed local process before removing its lock', 409);
    try { await handle.writeFile(JSON.stringify({ pid: process.pid })); return await run(); }
    finally { await handle.close(); await fs.unlink(lock); }
  }
  async cas(key, expectedEtag, bytes) {
    return this.locked(key, async () => {
      const current = await this.get(key);
      if ((current?.etag ?? null) !== expectedEtag) return false;
      const file = this.file(key); await fs.mkdir(path.dirname(file), { recursive: true });
      const temporary = file + '.' + randomUUID() + '.tmp';
      const handle = await fs.open(temporary, 'wx');
      try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
      try { await fs.rename(temporary, file); } catch (error) { await fs.unlink(temporary).catch(() => {}); throw error; }
      return true;
    });
  }
  async putIfAbsent(key, bytes) { return this.cas(key, null, bytes); }
}

export class MemoryStore {
  constructor() { this.values = new Map(); this.writes = 0; }
  async get(key) { validateKey(key); const bytes = this.values.get(key); return bytes ? { bytes: Buffer.from(bytes), etag: sha256(bytes) } : null; }
  async cas(key, expectedEtag, bytes) {
    validateKey(key); const current = this.values.get(key);
    if ((current ? sha256(current) : null) !== expectedEtag) return false;
    this.values.set(key, Buffer.from(bytes)); this.writes++; return true;
  }
  async putIfAbsent(key, bytes) { return this.cas(key, null, bytes); }
}
