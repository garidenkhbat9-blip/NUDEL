import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { presets, options } from '../../packages/runub-characters/src/characters.mjs';
import { createCatalogCharacter } from '../../packages/runub-characters/src/catalog-renderer.mjs';
import { createCatalogSelection } from '../../packages/runub-characters/src/catalog.mjs';
import { buildCharacter } from '../../packages/runub-characters/src/model.mjs';
import { prepareCharacterRelease } from '../../scripts/lib/character-release.mjs';

test('a never-hardcoded identity renders and animates through the unchanged original engine', async () => {
  const config = { ...presets[0], id: 'future-fixture', name: 'Future fixture' };
  const release = prepareCharacterRelease({ characters: [config], costumes: options.costume, releaseId: 'future-test',
    thumbnails: new Map([[config.id, await fs.readFile('dist/character-step1/portraits/city.png')]]),
    staticPreviews: new Map([[config.id, await fs.readFile('dist/character-step1/glb/city.glb')]]) });
  const entry = release.summaries[0];
  const manifest = JSON.parse(release.objects.get(entry.manifest.path).bytes);
  const selection = createCatalogSelection(entry, manifest);
  const shared = createCatalogCharacter(manifest, selection, config), original = buildCharacter(config);
  const matrices = root => { root.updateMatrixWorld(true); const values = []; root.traverse(node => values.push(node.matrixWorld.toArray())); return values; };
  for (const motion of ['idle', 'walk', 'run', 'celebrate', 'idle']) {
    for (let frame = 0; frame < 120; frame++) { shared.update(1/60, motion); original.update(1/60, motion); }
    assert.deepEqual(matrices(shared.root), matrices(original.root));
  }
  shared.dispose(); original.dispose();
});
