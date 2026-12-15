import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createShowroomRepository, createByteCache, packagedTransport } from '../../src/characters/repository.mjs';
import { parseSavedRunner, savedRunner, isEquipped, parseViewerCommand, parseViewerEvent } from '../../src/characters/contracts.mjs';
import { presets } from '../../packages/runub-characters/src/characters.mjs';
import { createCatalogCharacter } from '../../packages/runub-characters/src/catalog-renderer.mjs';
import { prepareCharacterRelease } from '../../scripts/lib/character-release.mjs';

const snapshot = JSON.parse(await fs.readFile(new URL('../../assets/characters/snapshot.json', import.meta.url)));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const repository = () => createShowroomRepository({ read: packagedTransport(snapshot), sha256 });

test('packaged catalog discovers all originals and loads all 96 authentic configurations offline', async () => {
  const repo = repository(), { entries } = await repo.discover();
  assert.deepEqual(entries.map(e => e.characterId).sort(), presets.map(p => p.id).sort());
  assert.ok(!JSON.stringify(snapshot).includes('publishing-review-runner'));
  assert.equal(Object.keys(snapshot.objects).filter(key => key.endsWith('.glb')).length, 0);
  for (const entry of entries) {
    const loaded = await repo.load(entry), original = presets.find(p => p.id === entry.characterId);
    assert.deepEqual(loaded.config, original);
    for (const outfit of loaded.manifest.outfits) {
      const value = await repo.load(entry, outfit.outfitId);
      assert.deepEqual(value.config, { ...original, costume: outfit.outfitId });
      const rig = createCatalogCharacter(value.manifest, value.selection, value.config);
      for (const motion of ['idle','walk','run','celebrate']) rig.update(.016, motion);
      rig.dispose();
    }
  }
});

test('pinned saved identity restores only against compatible catalog data', async () => {
  const repo = repository(), { snapshot: current, entries } = await repo.discover();
  const loaded = await repo.load(entries[0], 'armor');
  const saved = savedRunner(current.catalog.releaseId, { ...loaded.selection, animationId: 'run' }, loaded.manifest);
  assert.equal(saved.selection.animationId, 'idle');
  assert.deepEqual(parseSavedRunner(JSON.stringify(saved)), saved);
  assert.ok(isEquipped(saved, (await repo.restore(saved, entries)).selection));
  assert.equal(isEquipped(saved, { ...loaded.selection, outfitId: 'runner' }),false);
  await assert.rejects(repo.restore(saved, []), /changed or left/);
  await assert.rejects(repo.restore({ ...saved, selection: { ...saved.selection, assetVersion: 'a'.repeat(64) } }, entries), /changed or left/);
  await assert.rejects(repo.restore({ ...saved, selection: { ...saved.selection, outfitId: 'missing' } }, entries));
  for (const raw of ['{', 'null', '{}', JSON.stringify({ ...saved, version: 999 }), JSON.stringify({ ...saved, selection: { ...saved.selection, manifest: { path: 'https://evil.example' } } })]) assert.equal(parseSavedRunner(raw),null);
});

test('bridge rejects wrong sessions, versions, identities and malformed data', async () => {
  const repo = repository(), { entries } = await repo.discover(), loaded = await repo.load(entries[0]);
  const session = 'test-session-123';
  const command = { ...loaded, type: 'set', version: 1, session, requestId: 1 };
  assert.deepEqual(parseViewerCommand(JSON.stringify(command),session),command);
  for (const change of [{ session: 'wrong-session' }, { version: 2 }, { requestId: -1 }, { config: { ...loaded.config, id: 'wrong-id' } }, { selection: { ...loaded.selection, outfitId: 'missing' } }]) assert.equal(parseViewerCommand(JSON.stringify({ ...command,...change }),session),null);
  assert.equal(parseViewerCommand('x'.repeat(70000), session),null);
  assert.equal(parseViewerCommand(JSON.stringify({ type: 'motion', version: 1, session, requestId: 2, animationId: 'fly' }),session),null);
  const ack = { type: 'applied', version: 1, session, requestId: 1, characterId: entries[0].characterId, outfitId: loaded.selection.outfitId, durationMs: 10 };
  assert.deepEqual(parseViewerEvent(JSON.stringify(ack),session),ack);
  assert.equal(parseViewerEvent(JSON.stringify({ ...ack, session: 'stale-session' }),session),null);
});

test('LRU cache enforces bytes and avoids repeated immutable transport reads', async () => {
  const cache = createByteCache(4);
  await cache.put('a',new Uint8Array(2)); await cache.put('b',new Uint8Array(2)); await cache.get('a'); await cache.put('c',new Uint8Array(2));
  assert.equal(await cache.get('b'),undefined); assert.equal(cache.byteLength,4);
  await cache.put('large',new Uint8Array(10)); assert.equal(cache.byteLength,4);
  const reads = [], transport = packagedTransport(snapshot);
  const repo = createShowroomRepository({ read: (path,options) => { reads.push(path); return transport(path,options); }, sha256 });
  const { entries } = await repo.discover(); await repo.load(entries[0]); const count = reads.length;
  await repo.load(entries[0]); assert.equal(reads.length,count);
});

test('corrupt, missing and oversized packaged content fails before rendering', async () => {
  const broken = structuredClone(snapshot);
  broken.objects[broken.pointer.catalog.path].data += ' ';
  await assert.rejects(createShowroomRepository({ read: packagedTransport(broken), sha256 }).discover(), /limit|integrity/);
  const absent = structuredClone(snapshot); delete absent.objects[absent.pointer.catalog.path];
  await assert.rejects(createShowroomRepository({ read: packagedTransport(absent), sha256 }).discover(), /not available/);
  await assert.rejects(packagedTransport(snapshot)('channels/stable.json', { maxBytes: 1 }), /limit/);
});

test('new compatible catalog identities require no repository or renderer source changes', async () => {
  const character = { ...presets[0], id: 'future-runner', name: 'Future Runner' };
  const png = await fs.readFile(new URL(`../../dist/character-step1/portraits/${presets[0].id}.png`,import.meta.url));
  const glb = await fs.readFile(new URL(`../../dist/character-step1/glb/${presets[0].id}.glb`,import.meta.url));
  const release = prepareCharacterRelease({ characters: [character], costumes: ['runner'], thumbnails: new Map([[character.id,png]]), staticPreviews: new Map([[character.id,glb]]), releaseId: 'future-release', channel: 'stable' });
  const repo = createShowroomRepository({ sha256, read: async path => path.startsWith('channels/') ? Buffer.from(JSON.stringify(release.pointer)) : release.objects.get(path).bytes });
  const { entries } = await repo.discover(); assert.equal(entries[0].characterId,'future-runner');
  const loaded = await repo.load(entries[0]); const rig = createCatalogCharacter(loaded.manifest,loaded.selection,loaded.config);
  rig.update(.016,'run'); rig.dispose();
});
