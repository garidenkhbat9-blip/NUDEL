import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createShowroomRepository, createByteCache, packagedTransport } from '../../src/characters/repository.mjs';
import { parseSavedRunner, savedRunner, isEquipped, parseViewerCommand, parseViewerEvent } from '../../src/characters/contracts.mjs';
import { CHARS } from '../../src/characters/viewer/voxel/roster.mjs';
import { build, MATS } from '../../src/characters/viewer/voxel/engine.mjs';

const snapshot = JSON.parse(await fs.readFile(new URL('../../assets/characters/snapshot.json', import.meta.url)));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const repository = () => createShowroomRepository({ read: packagedTransport(snapshot), sha256 });

test('packaged catalog names exactly the runners and looks the viewer can draw', async () => {
  const repo = repository(), { entries } = await repo.discover();
  assert.deepEqual(entries.map(e => e.characterId), CHARS.map(def => def.id));
  assert.equal(Object.keys(snapshot.objects).filter(key => key.endsWith('.glb')).length, 0);
  for (const [index, entry] of entries.entries()) {
    const def = CHARS[index], { manifest } = await repo.load(entry);
    assert.equal(entry.name, def.name);
    assert.deepEqual(manifest.outfits.map(outfit => outfit.name), def.looks.map(look => look.name));
    for (const [look, outfit] of manifest.outfits.entries()) {
      const { config } = await repo.load(entry, outfit.outfitId);
      assert.deepEqual(config, { id: def.id, name: def.name, look });
      assert.deepEqual(outfit.animations.map(animation => animation.animationId), ['idle', 'run', 'celebrate']);
    }
  }
});

test('every look builds and holds a finite pose through each motion', () => {
  const materials = MATS();
  for (const def of CHARS) for (const [look, style] of def.looks.entries()) {
    const rig = build(def, style, materials);
    assert.ok(rig.stats.tris > 200 && rig.stats.tris < 6500, `${def.id} ${rig.stats.tris}`);
    for (const motion of ['idle', 'run', 'win']) for (let time = 0; time < 4; time += .13) {
      rig.pose(def.moves[motion](time, look)); rig.root.updateMatrixWorld(true);
      rig.root.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite), `${def.id} ${motion} ${time}`));
    }
    rig.dispose();
  }
});

test('every name on screen is Mongolian Cyrillic', () => {
  for (const def of CHARS) for (const text of [def.name, ...def.looks.map(look => look.name)]) assert.match(text, /^[А-ЯӨҮЁа-яөүё0-9 -]+$/);
});

test('pinned saved identity restores only against compatible catalog data', async () => {
  const repo = repository(), { snapshot: current, entries } = await repo.discover();
  const loaded = await repo.load(entries[0], 'look-2');
  const saved = savedRunner(current.catalog.releaseId, { ...loaded.selection, animationId: 'run' }, loaded.manifest);
  assert.equal(saved.selection.animationId, 'idle');
  assert.deepEqual(parseSavedRunner(JSON.stringify(saved)), saved);
  assert.ok(isEquipped(saved, (await repo.restore(saved, entries)).selection));
  assert.equal(isEquipped(saved, { ...loaded.selection, outfitId: 'look-1' }),false);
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

test('a runner saved from the earlier roster is dropped, not swapped for someone else', async () => {
  const repo = repository(), { snapshot: current, entries } = await repo.discover(), loaded = await repo.load(entries[0]);
  const old = savedRunner(current.catalog.releaseId, loaded.selection, loaded.manifest);
  old.selection = { ...old.selection, characterId: 'starlight', outfitId: 'hoodie' };
  assert.ok(parseSavedRunner(JSON.stringify(old)));
  await assert.rejects(repo.restore(old, entries), /changed or left/);
});
