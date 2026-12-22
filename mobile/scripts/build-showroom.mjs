// Generates the offline character files in assets/characters. No cloud writes.
//   node scripts/build-showroom.mjs           viewer, catalog and portraits (needs Playwright + Chrome)
//   node scripts/build-showroom.mjs --viewer  only the 3D viewer, after a change that keeps every look the same
import fs from 'node:fs/promises';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { CHARS } from '../src/characters/viewer/voxel/roster.mjs';
import { VOXEL_PROFILE, validateCatalog, validateChannel, validateManifest, validatePage, validateVoxelConfig } from '../packages/runub-characters/src/catalog.mjs';
import { encodeJson, sha256, validateReleaseGraph } from './lib/character-release.mjs';
import { renderPortraits } from './build-outfit-thumbnails.mjs';

const RELEASE = 'nudel-voxel-1', GENERATION = 2;
const OUT = 'assets/characters';
const report = {};
await fs.mkdir(OUT, { recursive: true });

const result = await build({ entryPoints: ['src/characters/viewer/main.mjs'], bundle: true, minify: true,
  format: 'iife', platform: 'browser', target: ['es2020'], write: false, legalComments: 'none', charset: 'utf8' });
const javascript = result.outputFiles[0].text;
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none';"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}canvas{display:block;width:100%;height:100%;touch-action:pan-y;-webkit-user-select:none;user-select:none}</style></head><body><script>window.__SHOWROOM_SESSION__="__SESSION_TOKEN__";window.__SHOWROOM_HOST__=__HOST_ORIGIN__;</script><script>${javascript.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await fs.writeFile(`${OUT}/viewer.json`, JSON.stringify({ html }));
Object.assign(report, { viewerHtmlBytes: Buffer.byteLength(html), viewerGzipBytes: gzipSync(html).length });

if (!process.argv.includes('--viewer')) {
  const portraits = await renderPortraits(), objects = new Map(), outfitImages = {};
  const asset = (bytes, mediaType) => {
    const hash = sha256(bytes), path = `objects/${hash}.${mediaType === 'image/png' ? 'png' : 'json'}`;
    const ref = { path, sha256: hash, bytes: bytes.length, mediaType };
    objects.set(path, { ref, bytes }); return ref;
  };
  const jsonAsset = value => asset(encodeJson(value), 'application/json');
  const characters = CHARS.map((def, index) => {
    const { looks } = portraits[index];
    const thumbnail = asset(Buffer.from(looks[0].png.split(',')[1], 'base64'), 'image/png');
    const content = { schemaVersion: 2, characterId: def.id, name: def.name, thumbnail, engineProfile: VOXEL_PROFILE, defaultOutfitId: 'look-1',
      outfits: def.looks.map((style, look) => ({ outfitId: `look-${look + 1}`, name: style.name,
        model: jsonAsset(validateVoxelConfig({ id: def.id, name: def.name, look })),
        animations: ['idle', 'run', 'celebrate'].map(animationId => ({ animationId, clip: null, loop: true })) })) };
    const assetVersion = sha256(encodeJson(content));
    looks.forEach((image, look) => { outfitImages[`${assetVersion}/look-${look + 1}`] = image.webp; });
    return { characterId: def.id, name: def.name, assetVersion, thumbnail, manifest: jsonAsset(validateManifest({ ...content, assetVersion })) };
  });
  const catalog = validateCatalog({ schemaVersion: 2, releaseId: RELEASE, characterCount: characters.length,
    pages: [jsonAsset(validatePage({ schemaVersion: 2, characters }))] });
  const pointer = validateChannel({ schemaVersion: 2, channel: 'stable', generation: GENERATION, catalog: jsonAsset(catalog) });
  validateReleaseGraph({ pointer, objects });
  const snapshot = { pointer, objects: {} };
  for (const [key, { bytes }] of objects) {
    const encoding = key.endsWith('.json') ? 'utf8' : 'base64';
    snapshot.objects[key] = { encoding, data: bytes.toString(encoding) };
  }
  await fs.writeFile(`${OUT}/snapshot.json`, JSON.stringify(snapshot));
  await fs.writeFile(`${OUT}/outfits.json`, JSON.stringify(outfitImages));
  Object.assign(report, { release: RELEASE, characters: characters.length, outfits: Object.keys(outfitImages).length,
    snapshotBytes: Buffer.byteLength(JSON.stringify(snapshot)), outfitImageBytes: Buffer.byteLength(JSON.stringify(outfitImages)),
    largestOutfitImage: Math.max(...Object.values(outfitImages).map(uri => Buffer.from(uri.split(',')[1], 'base64').length)) });
}
console.log(JSON.stringify(report, null, 2));
