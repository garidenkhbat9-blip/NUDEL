// Generates the offline starter snapshot and a self-contained viewer. No cloud writes.
import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { presets } from '../packages/runub-characters/src/characters.mjs';
import { validateReleaseGraph, sha256 } from './lib/character-release.mjs';

const release = path.resolve(process.argv[2] ?? 'dist/character-management-review');
const pointer = JSON.parse(await fs.readFile(path.join(release, 'channel-proposal.json'), 'utf8'));
const objects = new Map();
for (const file of await fs.readdir(path.join(release, 'objects'))) {
  objects.set(`objects/${file}`, { bytes: await fs.readFile(path.join(release, 'objects', file)) });
}
validateReleaseGraph({ pointer, objects });
const json = ref => JSON.parse(objects.get(ref.path).bytes);
const catalog = json(pointer.catalog);
const entries = catalog.pages.flatMap(ref => json(ref).characters);
if (JSON.stringify(entries.map(e => e.characterId).sort()) !== JSON.stringify(presets.map(p => p.id).sort())) {
  throw new Error('The packaged starter must contain exactly the original authoring identities, without review fixtures.');
}
const snapshot = { pointer: { ...pointer, channel: 'stable' }, objects: {} };
// Static GLBs are optional previews. Only portraits, metadata and procedural configurations ship.
for (const [key, { bytes }] of objects) if (!key.endsWith('.glb')) {
  snapshot.objects[key] = { encoding: key.endsWith('.json') ? 'utf8' : 'base64', data: bytes.toString(key.endsWith('.json') ? 'utf8' : 'base64') };
}
const result = await build({ entryPoints: ['src/characters/viewer/main.mjs'], bundle: true, minify: true,
  format: 'iife', platform: 'browser', target: ['es2020'], write: false, metafile: true, legalComments: 'none' });
const javascript = result.outputFiles[0].text;
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none';"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}canvas{display:block;width:100%;height:100%;touch-action:pan-y;-webkit-user-select:none;user-select:none}</style></head><body><script>window.__SHOWROOM_SESSION__="__SESSION_TOKEN__";window.__SHOWROOM_HOST__=__HOST_ORIGIN__;</script><script>${javascript.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await fs.mkdir('assets/characters', { recursive: true });
await fs.writeFile('assets/characters/snapshot.json', JSON.stringify(snapshot));
await fs.writeFile('assets/characters/viewer.json', JSON.stringify({ html }));
const report = { catalogVersion: catalog.releaseId, characters: entries.length, outfits: entries.reduce((sum,e) => sum + json(e.manifest).outfits.length, 0),
  snapshotBytes: Buffer.byteLength(JSON.stringify(snapshot)), viewerHtmlBytes: Buffer.byteLength(html), viewerGzipBytes: gzipSync(html).length,
  viewerSha256: sha256(html), dependencies: Object.keys(result.metafile.inputs), staticGlbsPackaged: 0 };
await fs.mkdir('dist/character-step4', { recursive: true });
await fs.writeFile('dist/character-step4/assets.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
