import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareCharacterRelease, sha256, encodeJson } from './lib/character-release.mjs';

const [lab, assets, output, releaseId] = process.argv.slice(2);
if (!lab || !assets || !output || !releaseId) throw new Error('Usage: node scripts/stage-character-catalog.mjs <lab> <Step 1 assets> <new output directory> <release-id>');
const target = path.resolve(output);
if (!target.startsWith(path.resolve('dist') + path.sep)) throw new Error('Local staging output must be inside this workspace dist directory');
const provenance = JSON.parse(await fs.readFile('packages/runub-characters/provenance.json', 'utf8'));
for (const file of ['src/characters.ts', 'src/model.ts']) {
  const bytes = await fs.readFile(path.join(lab, file));
  if (sha256(bytes) !== provenance.files[file].sourceSha256) throw new Error('Original source changed; regenerate and revalidate character assets before staging');
}
const { presets, options } = await import(pathToFileURL(path.join(lab, 'src/characters.ts')));
const thumbnails = new Map(), staticPreviews = new Map();
for (const preset of presets) {
  thumbnails.set(preset.id, await fs.readFile(path.join(assets, 'portraits', `${preset.id}.png`)));
  staticPreviews.set(preset.id, await fs.readFile(path.join(assets, 'glb', `${preset.id}.glb`)));
}
const release = prepareCharacterRelease({ characters: presets, costumes: options.costume, thumbnails, staticPreviews, releaseId });
// Refuse to overwrite a prepared release. All inputs are validated before any output.
await fs.mkdir(target);
await fs.mkdir(path.join(target, 'objects'));
for (const [key, object] of release.objects) await fs.writeFile(path.join(target, key), object.bytes, { flag: 'wx' });
await fs.writeFile(path.join(target, 'channel-proposal.json'), encodeJson(release.pointer), { flag: 'wx' });
await fs.writeFile(path.join(target, 'catalog-preview.json'), JSON.stringify({ ...release.catalog, characters: release.summaries }, null, 2));
const plan = {
  mode: 'local-architecture-preview', deployable: false,
  releaseId, sourceProvenance: provenance,
  totalBytes: [...release.objects.values()].reduce((sum, value) => sum + value.bytes.length, 0),
  immutableUploads: [...release.objects.values()].map(value => ({ ...value.ref, cacheControl: 'public, max-age=31536000, immutable' })),
  finalOperation: { type: 'compare-and-swap-channel', path: `channels/${release.pointer.channel}.json`,
    requires: 'Expected prior R2 ETag (or absence on first creation), authenticated approval, and all release gates passing', value: release.pointer },
  outstandingGates: ['Khronos glTF Validator reports', 'Fresh asset/source visual provenance gate', 'Physical-device performance acceptance',
    'Cloudflare domain/CORS/cache/auth configuration and staging URL verification', 'Production promotion approval'],
};
await fs.writeFile(path.join(target, 'publish-plan.json'), JSON.stringify(plan, null, 2));
console.log(JSON.stringify({ characters: release.summaries.length, outfits: release.summaries.length * options.costume.length,
  objects: release.objects.size, bytes: plan.totalBytes, output: target, deployed: false }));
