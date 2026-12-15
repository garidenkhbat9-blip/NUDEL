import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { characters, CHARACTER_IDS, OUTFIT_IDS, ANIMATION_IDS, createCharacterState, parseCharacterState, resolveAppearance } from '../../packages/runub-characters/src/index.mjs';
import { createCharacter } from '../../packages/runub-characters/src/renderer.mjs';
import { buildCharacter } from '../../packages/runub-characters/src/model.mjs';

const lab = process.env.RUNUB_LAB;
if (!lab) throw new Error('Set RUNUB_LAB to the original Character Lab');
const original = await import(pathToFileURL(path.join(lab, 'src/model.ts')));
const definitions = await import(pathToFileURL(path.join(lab, 'src/characters.ts')));
const snapshot = root => {
  root.updateMatrixWorld(true);
  const nodes = [];
  root.traverse(node => nodes.push({
    name: node.name, type: node.type, matrix: node.matrixWorld.toArray(),
    color: node.material?.color?.toArray(), roughness: node.material?.roughness,
    metalness: node.material?.metalness, flatShading: node.material?.flatShading,
    castShadow: node.castShadow, receiveShadow: node.receiveShadow,
    positions: node.geometry ? [...node.geometry.attributes.position.array] : undefined,
    normals: node.geometry ? [...node.geometry.attributes.normal.array] : undefined,
    indices: node.geometry ? [...node.geometry.index.array] : undefined,
  }));
  return nodes;
};

test('extracted source hashes still match the actual Lab', async () => {
  const provenance = JSON.parse(await fs.readFile(new URL('../../packages/runub-characters/provenance.json', import.meta.url)));
  for (const [file, metadata] of Object.entries(provenance.files)) {
    const source = await fs.readFile(path.join(lab, file));
    assert.equal(createHash('sha256').update(source).digest('hex'), metadata.sourceSha256);
    const output = await fs.readFile(new URL('../../packages/runub-characters/' + file.replace('.ts', '.mjs'), import.meta.url));
    assert.equal(createHash('sha256').update(output).digest('hex'), metadata.outputSha256);
  }
});

test('v1 IDs are stable and default outfits preserve all original appearance fields', () => {
  assert.deepEqual(CHARACTER_IDS, ['city','starlight','mint','ninja','sunny','bunny','fox','robo','cosmo','pixel','cloud','captain']);
  for (const preset of definitions.presets) {
    const state = createCharacterState(preset.id);
    assert.deepEqual(resolveAppearance(state), preset);
    assert.deepEqual(parseCharacterState(JSON.parse(JSON.stringify(state))), state);
    const config = resolveAppearance(state); config.shirt = '#000000';
    assert.equal(resolveAppearance(state).shirt, preset.shirt);
    for (const outfitId of OUTFIT_IDS) assert.deepEqual(resolveAppearance(createCharacterState(preset.id, 'run', outfitId)), { ...preset, costume: outfitId });
  }
  assert.ok(Object.isFrozen(characters[0].appearance));
});

test('bridge contract rejects unsupported, malformed and ambiguous state', () => {
  const state = createCharacterState('city');
  for (const bad of [null, [], 'city', {}, { ...state, schemaVersion: 2 }, { ...state, catalogVersion: 'future' },
    { ...state, characterId: 'custom' }, { ...state, outfitId: 'spacesuit' }, { ...state, animation: 'Party' },
    { ...state, extra: true }, { ...state, characterId: 0 }, Object.create(state)]) {
    assert.equal(parseCharacterState(bad), null);
    assert.throws(() => resolveAppearance(bad), TypeError);
  }
  assert.throws(() => createCharacterState('saved-123'), TypeError);
});

test('all 12 models and four motions match the original, including outfit overrides', () => {
  for (const preset of definitions.presets) {
    const actual = createCharacter(createCharacterState(preset.id));
    const expected = original.buildCharacter(preset);
    assert.deepEqual(snapshot(actual.root), snapshot(expected.root), preset.id);
    for (const animation of [...ANIMATION_IDS, 'idle']) {
      for (let frame = 0; frame < 120; frame++) {
        actual.update(1 / 60, animation); expected.update(1 / 60, animation);
        if (frame % 30 === 0) assert.deepEqual(snapshot(actual.root), snapshot(expected.root), `${preset.id}/${animation}/${frame}`);
      }
    }
    actual.dispose(); expected.dispose();
    for (const costume of OUTFIT_IDS) {
      const custom = buildCharacter({ ...preset, costume });
      const baseline = original.buildCharacter({ ...preset, costume });
      assert.deepEqual(snapshot(custom.root), snapshot(baseline.root));
      custom.dispose(); baseline.dispose();
    }
  }
});

test('wrapper rejects bad timing and safely disposes shared resources once', () => {
  const rig = createCharacter(createCharacterState('bunny'));
  const scene = new THREE.Scene(); scene.add(rig.root);
  const resources = new Set();
  rig.root.traverse(node => { if (node.isMesh) { resources.add(node.geometry); resources.add(node.material); } });
  let disposals = 0;
  for (const resource of resources) resource.addEventListener('dispose', () => disposals++);
  for (const delta of [-1, Infinity, NaN, '1']) assert.throws(() => rig.update(delta, 'idle'));
  assert.throws(() => rig.update(0, 'dance'));
  rig.dispose(); rig.dispose();
  assert.equal(disposals, resources.size); assert.equal(scene.children.length, 0);
  assert.throws(() => rig.update(0, 'idle'));
});

test('record measured mesh, material and geometry budgets for all presets', async () => {
  const rows = characters.map(character => {
    const rig = createCharacter(createCharacterState(character.characterId));
    const geometry = new Set(), materials = new Set(); let meshes = 0, triangles = 0;
    rig.root.traverse(node => { if (node.isMesh) {
      meshes++; geometry.add(node.geometry); materials.add(node.material);
      triangles += node.geometry.index.count / 3;
    } });
    const bounds = new THREE.Box3().setFromObject(rig.root);
    const geometryBytes = [...geometry].reduce((sum, geo) => sum + geo.index.array.byteLength +
      Object.values(geo.attributes).reduce((bytes, attribute) => bytes + attribute.array.byteLength, 0), 0);
    assert.equal(geometry.size, 1); assert.ok(meshes < 130); assert.ok(materials.size <= 16);
    rig.dispose();
    return { characterId: character.characterId, meshes, triangles, materials: materials.size,
      geometryBytes, min: bounds.min.toArray(), max: bounds.max.toArray() };
  });
  const directory = new URL('../../dist/character-step1/', import.meta.url);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(new URL(`metrics-r${THREE.REVISION}.json`, directory), JSON.stringify(rows, null, 2));
});

// Run the seven existing Lab regressions against the same selected Three.js runtime.
await import(pathToFileURL(path.join(lab, 'tests/characters.test.mjs')));
