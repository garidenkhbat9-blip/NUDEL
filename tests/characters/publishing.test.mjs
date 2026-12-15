import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadRelease, mergeRelease } from '../../tools/character-publisher/release-io.mjs';
import { CharacterPublisher } from '../../tools/character-publisher/service.mjs';
import { MemoryStore, FileStore } from '../../tools/character-publisher/stores.mjs';
import { R2Store } from '../../tools/character-publisher/r2-store.mjs';
import worker from '../../tools/character-publisher/worker.mjs';
import { verifyAsset, validatePublishedGraph } from '../../tools/character-publisher/policy.mjs';
import { encodeJson, sha256, prepareCharacterRelease } from '../../scripts/lib/character-release.mjs';
import { presets, options } from '../../packages/runub-characters/src/characters.mjs';
import { createCatalogClient } from '../../packages/runub-characters/src/catalog-client.mjs';
import { createCatalogSelection } from '../../packages/runub-characters/src/catalog.mjs';

const owner = { id: 'local-test-operator', roles: ['publisher', 'approver'] };
const publisher = { id: 'publisher-only', roles: ['publisher'] };
const base = await loadRelease('dist/character-management-review');
const second = await mergeRelease(base, base, 'second-publish-release');
const fixture = { ...presets[0], id: 'new-publish-fixture', name: 'New publish fixture' };
const additionRaw = prepareCharacterRelease({ characters: [fixture], costumes: options.costume, releaseId: 'new-fixture-release',
  thumbnails: new Map([[fixture.id, await fs.readFile('dist/character-step1/portraits/city.png')]]),
  staticPreviews: new Map([[fixture.id, await fs.readFile('dist/character-step1/glb/city.glb')]]) });
const addition = { ...await validatePublishedGraph(additionRaw.pointer.catalog, async key => additionRaw.objects.get(key)?.bytes), pointer: additionRaw.pointer };
const withNew = await mergeRelease(base, addition, 'new-character-release');
function system() { const assets = new MemoryStore(), control = new MemoryStore(); return { assets, control, service: new CharacterPublisher({ assets, control }) }; }
const request = (release, jobId = 'first-job', expectedEtag = null) => ({ jobId, channel: 'preview', expectedEtag, catalog: release.pointer.catalog });
async function publish(service, release = base, jobId = 'first-job', expectedEtag = null) {
  await service.stage(owner, request(release, jobId, expectedEtag), release.assets);
  await service.approve(owner, jobId, release.pointer.catalog.sha256);
  return service.promote(owner, jobId);
}
const code = expected => error => error.code === expected;

test('publishing policy validates all twelve originals and all 96 original outfits', () => {
  assert.equal(base.report.characters, 12); assert.equal(base.report.outfits, 96); assert.equal(base.report.animatedGlbs, 0);
  assert.equal(base.report.rendering, 'one-active-character');
});

test('assets remain immutable; request IDs and promotion retries are idempotent', async () => {
  const { service, assets } = system();
  const initial = await service.stage(owner, request(base), base.assets), writes = assets.writes;
  const repeated = await service.stage(owner, request(base), base.assets);
  assert.equal(repeated.duplicate, true); assert.equal(assets.writes, writes);
  assert.equal(repeated.requestHash, initial.requestHash);
  await assert.rejects(service.stage(owner, request(second), second.assets), code('DUPLICATE_REQUEST_CONFLICT'));
  await service.approve(owner, 'first-job', base.pointer.catalog.sha256);
  const [a, b] = await Promise.all([service.promote(owner, 'first-job'), service.promote(owner, 'first-job')]);
  assert.equal(a.commitHash, b.commitHash); assert.equal((await service.history('preview')).length, 1);
  await assert.rejects(service.immutable(assets, base.pointer.catalog.path, Buffer.from('other bytes')), code('IMMUTABLE_CONFLICT'));
});

test('missing or corrupt local assets fail before any upload or channel creation', async () => {
  for (const corrupt of [false, true]) {
    const { service, assets } = system(), files = new Map(base.assets);
    if (corrupt) files.set(base.pointer.catalog.path, { ref: base.pointer.catalog, bytes: Buffer.from('bad') });
    else files.delete(base.pointer.catalog.path);
    await assert.rejects(service.stage(owner, request(base), files), code(corrupt ? 'INTEGRITY' : 'MISSING_ASSET'));
    assert.equal(assets.writes, 0); assert.equal((await service.head('preview')).commit, null);
  }
});

test('an interrupted upload cannot create a stage receipt or promote a partial catalog', async () => {
  const { service, assets, control } = system(); let count = 0;
  const original = assets.putIfAbsent.bind(assets);
  assets.putIfAbsent = async (...args) => { if (++count === 4) throw new Error('simulated upload interruption'); return original(...args); };
  await assert.rejects(service.stage(owner, request(base), base.assets), /interruption/);
  assert.equal(await control.get('jobs/first-job.json'), null);
  await assert.rejects(service.promote(owner, 'first-job'), code('JOB_NOT_FOUND'));
  assert.equal((await service.head('preview')).commit, null);
});

test('staging and promotion each require a complete verified graph', async () => {
  const { service, assets } = system();
  await service.stage(owner, request(base), base.assets);
  await service.approve(owner, 'first-job', base.pointer.catalog.sha256);
  const thumbnail = base.summaries[0].thumbnail;
  assets.values.set(thumbnail.path, Buffer.alloc(thumbnail.bytes));
  await assert.rejects(service.promote(owner, 'first-job'), code('INTEGRITY'));
  assert.equal((await service.head('preview')).commit, null);
});

test('unauthorized publishing and approval bypasses are rejected', async () => {
  const { service, assets } = system();
  await assert.rejects(service.stage(null, request(base), base.assets), code('UNAUTHORIZED'));
  assert.equal(assets.writes, 0);
  await service.stage(publisher, request(base), base.assets);
  await assert.rejects(service.approve(publisher, 'first-job', base.pointer.catalog.sha256), code('UNAUTHORIZED'));
  await assert.rejects(service.promote(owner, 'first-job'), code('APPROVAL_REQUIRED'));
  await assert.rejects(service.approve(owner, 'first-job', '0'.repeat(64)), code('APPROVAL_MISMATCH'));
});

test('concurrent catalog updates have exactly one atomic winner', async () => {
  const { service } = system();
  await service.stage(owner, request(base, 'job-a'), base.assets); await service.stage(owner, request(second, 'job-b'), second.assets);
  await service.approve(owner, 'job-a', base.pointer.catalog.sha256); await service.approve(owner, 'job-b', second.pointer.catalog.sha256);
  const results = await Promise.allSettled([service.promote(owner, 'job-a'), service.promote(owner, 'job-b')]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.code, 'CATALOG_CONFLICT');
  assert.equal((await service.head('preview')).commit.pointer.generation, 1);
});

test('stale updates cannot remove existing characters; rollback restores the exact prior version', async () => {
  const { service } = system(); const first = await publish(service);
  const head = await service.head('preview');
  await assert.rejects(service.stage(owner, request(second, 'stale-job'), second.assets), code('CATALOG_CONFLICT'));
  await publish(service, withNew, 'with-new-character', head.etag);
  const next = await service.head('preview');
  await assert.rejects(service.stage(owner, request(base, 'accidental-removal', next.etag), base.assets), code('CHARACTER_REMOVAL_BLOCKED'));
  const rollback = await service.stageRollback(owner, { jobId: 'rollback-first', channel: 'preview', expectedEtag: next.etag, targetCommit: first.commitHash });
  assert.equal(rollback.catalog.sha256, base.pointer.catalog.sha256);
  await service.approve(owner, 'rollback-first', rollback.catalog.sha256); const restored = await service.promote(owner, 'rollback-first');
  assert.equal(restored.pointer.catalog.sha256, first.pointer.catalog.sha256); assert.equal(restored.pointer.generation, 3);
  assert.equal((await service.history('preview')).length, 3);
});

test('animated GLBs, oversized assets and corrupt PNGs are blocked by mobile policy', async () => {
  const bytes = await fs.readFile('dist/character-animation-investigation/city.glb');
  const hash = sha256(bytes), ref = { path: `objects/${hash}.glb`, sha256: hash, bytes: bytes.length, mediaType: 'model/gltf-binary' };
  assert.throws(() => verifyAsset(ref, bytes), code('MODEL_BUDGET'));
  // Exercise animation rejection independently of the file-size gate.
  const staticBytes = await fs.readFile('dist/character-step1/glb/city.glb');
  const originalJsonLength = staticBytes.readUInt32LE(12);
  const gltf = JSON.parse(staticBytes.subarray(20, 20 + originalJsonLength));
  gltf.animations = [{ name: 'unapproved-motion', channels: [], samplers: [] }];
  const json = Buffer.from(JSON.stringify(gltf));
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20); json.copy(padded);
  const header = Buffer.from(staticBytes.subarray(0, 20));
  const animated = Buffer.concat([header, padded, staticBytes.subarray(20 + originalJsonLength)]);
  animated.writeUInt32LE(animated.length, 8); animated.writeUInt32LE(padded.length, 12);
  const animatedHash = sha256(animated);
  assert.throws(() => verifyAsset({ path: `objects/${animatedHash}.glb`, sha256: animatedHash, bytes: animated.length, mediaType: 'model/gltf-binary' }, animated), code('GLB_UNSUPPORTED'));
  const png = Buffer.from(base.assets.get(base.summaries[0].thumbnail.path).bytes); png[40] ^= 1;
  const pngHash = sha256(png);
  assert.throws(() => verifyAsset({ path: `objects/${pngHash}.png`, sha256: pngHash, bytes: png.length, mediaType: 'image/png' }, png), code('PNG_INVALID'));
});

test('filesystem CAS works across separate store instances and rejects path traversal', async () => {
  await fs.mkdir('dist/character-step3', { recursive: true }); const directory = await fs.mkdtemp(path.resolve('dist/character-step3/cas-'));
  const a = new FileStore(directory), b = new FileStore(directory);
  const results = await Promise.all([a.cas('head.json', null, Buffer.from('a')), b.cas('head.json', null, Buffer.from('b'))]);
  assert.equal(results.filter(Boolean).length, 1);
  await assert.rejects(a.get('../outside.json'), code('INVALID_KEY'));
  assert.equal(await a.cas('head.json', 'stale', Buffer.from('c')), false);
});

function fakeR2(store = new MemoryStore()) {
  return { store,
    async get(key) { const value = await store.get(key); return value ? { size: value.bytes.length, etag: value.etag, arrayBuffer: async () => Uint8Array.from(value.bytes).buffer } : null; },
    async put(key, value, options) {
      const conditional = options.onlyIf;
      const expected = conditional instanceof Headers ? (assert.equal(conditional.get('If-None-Match'), '*'), null) : conditional.etagMatches;
      return await store.cas(key, expected, value) ? { etag: sha256(value) } : null;
    },
  };
}
const secrets = { PUBLISHER_TOKEN: 'test-publisher-secret-00000000000000000000', APPROVER_TOKEN: 'test-approver-secret-00000000000000000000' };

test('R2 adapter respects conditional creation and failed preconditions', async () => {
  const binding = fakeR2(), store = new R2Store(binding);
  assert.equal(await store.putIfAbsent('heads/preview.json', Buffer.from('one')), true);
  assert.equal(await store.putIfAbsent('heads/preview.json', Buffer.from('two')), false);
  const first = await store.get('heads/preview.json');
  assert.equal(await store.cas('heads/preview.json', first.etag, Buffer.from('two')), true);
  assert.equal(await store.cas('heads/preview.json', first.etag, Buffer.from('three')), false);
});

test('HTTP staging API rejects unauthorized and production writes without leaking credentials', async () => {
  const env = { ...secrets, DEPLOYMENT_ENVIRONMENT: 'staging', CHARACTER_ASSETS: fakeR2(), CHARACTER_CONTROL: fakeR2() };
  for (const token of [undefined, 'wrong-secret']) {
    const result = await worker.fetch(new Request('https://staging.invalid/v1/stage', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} }), env);
    assert.equal(result.status, 403); const text = await result.text(); assert.ok(!text.includes(secrets.PUBLISHER_TOKEN));
  }
  const denied = await worker.fetch(new Request('https://staging.invalid/v1/approve', { method: 'POST', headers: { Authorization: `Bearer ${secrets.PUBLISHER_TOKEN}`, 'Content-Type': 'application/json' }, body: '{}' }), env);
  assert.equal(denied.status, 403);
  const production = await worker.fetch(new Request('https://staging.invalid/v1/stage', { method: 'POST' }), { ...env, DEPLOYMENT_ENVIRONMENT: 'production' });
  assert.equal(production.status, 503); assert.equal(env.CHARACTER_ASSETS.store.writes, 0);
});

test('new character is discovered through the Worker catalog API and loads on demand with cache reuse', async () => {
  const env = { ...secrets, DEPLOYMENT_ENVIRONMENT: 'staging', CHARACTER_ASSETS: fakeR2(), CHARACTER_CONTROL: fakeR2() };
  const api = async (route, body, approve = false) => {
    const result = await worker.fetch(new Request(`https://staging.invalid${route}`, { method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${approve ? secrets.APPROVER_TOKEN : secrets.PUBLISHER_TOKEN}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
    const data = await result.json(); assert.equal(result.status, 200, JSON.stringify(data)); return data;
  };
  for (const asset of withNew.assets.values()) await api('/v1/assets', { ref: asset.ref, base64: asset.bytes.toString('base64') });
  await api('/v1/stage', request(withNew, 'http-new-character'));
  const notVisible = await worker.fetch(new Request('https://staging.invalid/channels/preview.json'), env); assert.equal(notVisible.status, 404);
  assert.equal(notVisible.headers.get('Cache-Control'), 'no-store');
  await api('/v1/approve', { jobId: 'http-new-character', catalogSha256: withNew.pointer.catalog.sha256 }, true);
  await api('/v1/promote', { jobId: 'http-new-character' }, true);
  const downloads = [], cache = new Map();
  const client = createCatalogClient({ supportedProfiles: ['runub-procedural-v1'], sha256,
    cache: { get: async key => cache.get(key), put: async (key, bytes) => { cache.set(key, bytes); } },
    read: async key => { downloads.push(key); const response = await worker.fetch(new Request(`https://staging.invalid/${key}`), env); assert.equal(response.status, 200); return new Uint8Array(await response.arrayBuffer()); } });
  const snapshot = await client.refresh('preview'), page = await client.page(snapshot.catalog, 0);
  assert.equal(page.characters.length, 13); assert.equal(downloads.length, 3);
  const summary = page.characters.find(entry => entry.characterId === fixture.id); assert.ok(summary);
  const detail = await client.manifest(summary), selected = createCatalogSelection(summary, detail);
  const loaded = await client.selection(selected); assert.equal(JSON.parse(Buffer.from(loaded.modelBytes)).id, fixture.id);
  const count = downloads.length; await client.selection(selected); assert.equal(downloads.length, count);
  const img = await worker.fetch(new Request(`https://staging.invalid/${summary.thumbnail.path}`), env);
  assert.equal(img.headers.get('Cache-Control'), 'public, max-age=31536000, immutable'); assert.equal(img.headers.get('Access-Control-Allow-Origin'), '*');
  const etag = img.headers.get('ETag');
  const cached = await worker.fetch(new Request(`https://staging.invalid/${summary.thumbnail.path}`, { headers: { 'If-None-Match': etag } }), env); assert.equal(cached.status, 304);
});
