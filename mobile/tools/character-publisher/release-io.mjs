import fs from 'node:fs/promises';
import path from 'node:path';
import { encodeJson, sha256 } from '../../scripts/lib/character-release.mjs';
import { validateChannel, validatePage, validateCatalog } from '../../packages/runub-characters/src/catalog.mjs';
import { validatePublishedGraph, ensure } from './policy.mjs';

export async function loadRelease(directory) {
  const root = path.resolve(directory), pointer = validateChannel(JSON.parse(await fs.readFile(path.join(root, 'channel-proposal.json'), 'utf8')));
  const checked = await validatePublishedGraph(pointer.catalog, async key => {
    const file = path.resolve(root, key); ensure(file.startsWith(root + path.sep), 'INVALID_PATH', 'Release path escaped root');
    try { return await fs.readFile(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  });
  return { pointer, ...checked };
}
export async function writeRelease(directory, release, additional = {}) {
  const checked = await validatePublishedGraph(release.pointer.catalog, async key => release.assets.get(key)?.bytes);
  await fs.mkdir(directory); // Never overwrite an earlier reviewed release.
  await fs.mkdir(path.join(directory, 'objects'));
  for (const [key, object] of checked.assets) await fs.writeFile(path.join(directory, key), object.bytes, { flag: 'wx' });
  await fs.writeFile(path.join(directory, 'channel-proposal.json'), encodeJson(release.pointer));
  await fs.writeFile(path.join(directory, 'validation.json'), JSON.stringify({ ...checked.report, validationDigest: checked.validationDigest, ...additional }, null, 2));
  await fs.writeFile(path.join(directory, 'catalog-preview.json'), JSON.stringify({ catalog: checked.catalog, characters: checked.summaries }, null, 2));
}
/** One-character upsert, retaining existing identities and avoiding a client roster edit. */
export async function mergeRelease(base, additions, releaseId) {
  const assets = new Map(base.assets), entries = new Map(base.summaries.map(entry => [entry.characterId, entry]));
  for (const [key, value] of additions.assets) assets.set(key, value);
  for (const entry of additions.summaries) entries.set(entry.characterId, entry);
  const asset = value => { const bytes = encodeJson(value), hash = sha256(bytes), ref = { path: `objects/${hash}.json`, sha256: hash, bytes: bytes.length, mediaType: 'application/json' }; assets.set(ref.path, { ref, bytes }); return ref; };
  const summaries = [...entries.values()].sort((a, b) => a.characterId.localeCompare(b.characterId, 'en'));
  const pages = [];
  for (let i = 0; i < summaries.length; i += 100) pages.push(asset(validatePage({ schemaVersion: 2, characters: summaries.slice(i, i + 100) })));
  const catalog = validateCatalog({ schemaVersion: 2, releaseId, characterCount: summaries.length, pages });
  const pointer = { schemaVersion: 2, channel: 'preview', generation: 1, catalog: asset(catalog) };
  const checked = await validatePublishedGraph(pointer.catalog, async key => assets.get(key)?.bytes);
  return { ...checked, pointer }; // Prune superseded root/page objects from upload set.
}
