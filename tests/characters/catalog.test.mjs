import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { presets, options } from '../../packages/runub-characters/src/characters.mjs';
import { prepareCharacterRelease, validateReleaseGraph, sha256, encodeJson } from '../../scripts/lib/character-release.mjs';
import { createCatalogClient } from '../../packages/runub-characters/src/catalog-client.mjs';
import { PROCEDURAL_PROFILE, validateAssetRef, validateManifest, validateSelection, createCatalogSelection } from '../../packages/runub-characters/src/catalog.mjs';

const thumbnails = new Map(), staticPreviews = new Map();
for (const preset of presets) {
  thumbnails.set(preset.id, await fs.readFile(new URL(`../../dist/character-step1/portraits/${preset.id}.png`, import.meta.url)));
  staticPreviews.set(preset.id, await fs.readFile(new URL(`../../dist/character-step1/glb/${preset.id}.glb`, import.meta.url)));
}
const prepare = overrides => prepareCharacterRelease({ characters: presets, costumes: options.costume, thumbnails, staticPreviews, releaseId: 'test-release', ...overrides });
const release = prepare();
const document = ref => JSON.parse(release.objects.get(ref.path).bytes);
const entry = release.summaries.find(value => value.characterId === 'city');
const manifest = document(entry.manifest);
function harness({ supportedProfiles = [PROCEDURAL_PROFILE] } = {}) {
  const cache = new Map(), reads = [];
  let offline = false, corrupt = false, pointer = release.pointer;
  const read = async (key, { maxBytes }) => {
    reads.push(key);
    if (offline) throw new Error('Network unavailable');
    const bytes = key.startsWith('channels/') ? encodeJson(pointer) : release.objects.get(key)?.bytes;
    if (!bytes) throw new Error('404');
    assert.ok(bytes.length <= maxBytes);
    if (corrupt && key.startsWith('objects/')) { const broken = Buffer.from(bytes); broken[0] ^= 1; return broken; }
    return bytes;
  };
  const settings = { read, sha256, supportedProfiles, cache: { get: async key => cache.get(key), put: async (key, bytes) => { cache.set(key, bytes); } } };
  return { client: createCatalogClient(settings), settings, cache, reads, offline: () => { offline = true; }, corrupt: () => { corrupt = true; }, pointer: value => { pointer = value; } };
}

test('catalog keeps every original appearance and all four animations in every outfit', () => {
  assert.equal(release.catalog.characterCount, presets.length);
  for (const summary of release.summaries) {
    const original = presets.find(value => value.id === summary.characterId);
    const detail = validateManifest(document(summary.manifest));
    const defaultOutfit = detail.outfits.find(value => value.outfitId === detail.defaultOutfitId);
    assert.deepEqual(document(defaultOutfit.model), original);
    assert.equal(detail.outfits.length, options.costume.length);
    for (const outfit of detail.outfits) {
      assert.deepEqual(document(outfit.model), { ...original, costume: outfit.outfitId });
      assert.deepEqual(outfit.animations.map(animation => animation.animationId), ['idle', 'walk', 'run', 'celebrate']);
    }
  }
});

test('new IDs publish as data and a 205-character fixture uses three bounded discovery pages', () => {
  const additions = Array.from({ length: 205 }, (_, i) => ({ ...presets[0], id: `fixture-${i}`, name: `Fixture ${i}` }));
  const result = prepare({ characters: additions, thumbnails: new Map(additions.map(c => [c.id, thumbnails.get('city')])),
    staticPreviews: new Map(additions.map(c => [c.id, staticPreviews.get('city')])) });
  assert.equal(result.catalog.characterCount, 205); assert.equal(result.catalog.pages.length, 3);
  assert.deepEqual(result.catalog.pages.map(ref => JSON.parse(result.objects.get(ref.path).bytes).characters.length), [100, 100, 5]);
  assert.ok(result.summaries.some(summary => summary.characterId === 'fixture-204'));
});

test('release metadata never changes existing character asset versions or overwrites objects', () => {
  const next = prepare({ releaseId: 'test-next-release', generation: 2 });
  assert.deepEqual(next.summaries, release.summaries);
  assert.notEqual(next.pointer.catalog.sha256, release.pointer.catalog.sha256);
  for (const [key, object] of release.objects) if (next.objects.has(key)) assert.deepEqual(next.objects.get(key).bytes, object.bytes);
  const changed = prepare({ characters: presets.map(p => p.id === 'city' ? { ...p, shirt: '#010203' } : p) });
  assert.notEqual(changed.summaries.find(e => e.characterId === 'city').assetVersion, entry.assetVersion);
  assert.equal(changed.summaries.find(e => e.characterId === 'mint').assetVersion, release.summaries.find(e => e.characterId === 'mint').assetVersion);
});

test('invalid assets, identities, unsafe paths and unavailable animations fail closed', () => {
  assert.throws(() => prepare({ characters: [presets[0], presets[0]] }), /duplicate/);
  assert.throws(() => prepare({ thumbnails: new Map() }), /thumbnail/);
  assert.throws(() => prepare({ staticPreviews: new Map([['city', Buffer.from('broken')]]) }), /GLB/);
  for (const path of ['../secret', 'https://evil.invalid/a.glb', 'objects/%2e%2e/a.json']) assert.throws(() => validateAssetRef({ ...entry.manifest, path }));
  assert.throws(() => validateManifest({ ...manifest, schemaVersion: 999 }));
  const selection = createCatalogSelection(entry, manifest);
  assert.throws(() => validateSelection({ ...selection, assetVersion: '0'.repeat(64) }, manifest));
  assert.throws(() => validateSelection({ ...selection, animationId: 'missing' }, manifest));
  assert.throws(() => validateSelection({ ...selection, outfitId: 'missing' }, manifest));
});

test('discovery fetches no models; selected content is verified, cached and pinned', async () => {
  const h = harness();
  const snapshot = await h.client.refresh('preview');
  const page = await h.client.page(snapshot.catalog, 0);
  assert.equal(page.characters.length, 12); assert.equal(h.reads.length, 3);
  const detail = await h.client.manifest(entry);
  const state = createCatalogSelection(entry, detail);
  const loaded = await h.client.selection(state);
  assert.deepEqual(JSON.parse(Buffer.from(loaded.modelBytes)), presets[0]);
  const count = h.reads.length;
  await h.client.selection(state); assert.equal(h.reads.length, count);
  h.offline();
  const stale = await h.client.refresh('preview'); assert.equal(stale.stale, true);
  assert.equal(stale.pointer.catalog.sha256, snapshot.pointer.catalog.sha256);
  const coldClient = createCatalogClient(h.settings);
  assert.equal((await coldClient.restore(snapshot.pointer)).stale, true);
  assert.deepEqual((await coldClient.selection(state)).modelBytes, loaded.modelBytes);
});

test('corrupted cache is refetched; corrupted network bytes never reach the renderer', async () => {
  const h = harness(); await h.client.asset(entry.thumbnail);
  h.cache.set(entry.thumbnail.path, Buffer.alloc(entry.thumbnail.bytes));
  const actual = await h.client.asset(entry.thumbnail); assert.equal(sha256(actual), entry.thumbnail.sha256);
  h.cache.clear(); h.corrupt();
  await assert.rejects(h.client.asset(entry.thumbnail), /integrity/);
  assert.equal(h.cache.has(entry.thumbnail.path), false);
});

test('missing models and unsupported renderer profiles produce errors without substitutions', async () => {
  const h = harness();
  await h.client.manifest(entry); h.offline();
  await assert.rejects(h.client.selection(createCatalogSelection(entry, manifest)), /Network/);
  const oldClient = harness({ supportedProfiles: [] });
  await assert.rejects(oldClient.client.manifest(entry), /Unsupported engine/);
});

test('immutable downloads coalesce and corrupt metadata cannot borrow a pending result', async () => {
  const h = harness();
  await Promise.all([h.client.asset(entry.thumbnail), h.client.asset(entry.thumbnail)]);
  assert.equal(h.reads.length, 1);
  await assert.rejects(h.client.asset({ ...entry.thumbnail, bytes: entry.thumbnail.bytes + 1 }), /integrity/);
});

test('a release cannot activate with missing or corrupted transitive objects', () => {
  const objects = new Map(release.objects); objects.delete(entry.thumbnail.path);
  assert.throws(() => validateReleaseGraph({ objects, pointer: release.pointer }), /Missing/);
});

test('old generations and conflicting channel pointers retain the last good snapshot', async () => {
  const h = harness(); h.pointer({ ...release.pointer, generation: 3 });
  const good = await h.client.refresh('preview');
  h.pointer({ ...release.pointer, generation: 2 });
  const stale = await h.client.refresh('preview');
  assert.equal(stale.stale, true); assert.equal(stale.pointer.generation, good.pointer.generation);
  h.pointer({ ...release.pointer, generation: 3, catalog: entry.manifest });
  const conflict = await h.client.refresh('preview');
  assert.equal(conflict.stale, true); assert.match(conflict.error, /conflicting/);
});
