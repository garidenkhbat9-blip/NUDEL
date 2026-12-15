import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { options } from '../../packages/runub-characters/src/characters.mjs';
import { validateProceduralConfig } from '../../packages/runub-characters/src/catalog.mjs';
import { prepareCharacterRelease, encodeJson, sha256 } from '../../scripts/lib/character-release.mjs';
import { validatePublishedGraph, ensure } from './policy.mjs';
import { loadRelease, mergeRelease, writeRelease } from './release-io.mjs';

const flags = {};
for (let i = 2; i < process.argv.length; i += 2) flags[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
ensure(flags.draft && flags.map && flags.out && flags['release-id'], 'ARGUMENT', 'Required: --draft file --map installed-map-directory --out new-directory --release-id id [--base existing-release]');
const draftBytes = await fs.readFile(flags.draft); ensure(draftBytes.length <= 16384, 'DRAFT_BUDGET', 'Draft is too large');
const draft = JSON.parse(draftBytes);
ensure(draft.format === 'nudel-character-draft-v1' && draft.engineProfile === 'runub-procedural-v1', 'DRAFT_FORMAT', 'Unsupported draft/profile');
const config = validateProceduralConfig(draft.character);
ensure(config.id !== 'custom' && !config.id.startsWith('saved-'), 'STABLE_ID_REQUIRED', 'Assign a permanent character ID before publishing');
const provenance = JSON.parse(await fs.readFile('packages/runub-characters/provenance.json', 'utf8'));
ensure(sha256(await fs.readFile('packages/runub-characters/src/model.mjs')) === provenance.files['src/model.ts'].outputSha256, 'ENGINE_CHANGED', 'Engine differs from its validated extraction');
const { chromium } = await import(pathToFileURL(path.join(path.resolve(flags.map), 'node_modules/playwright/index.mjs')));
const server = createServer(async (request, reply) => {
  try {
    if (request.method !== 'GET') { reply.writeHead(405); reply.end(); return; }
    const url = new URL(request.url, 'http://127.0.0.1'); reply.setHeader('Cache-Control', 'no-store');
    if (url.pathname === '/') { reply.setHeader('Content-Type', 'text/html'); reply.end('<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/prepare-page.mjs"></script>'); return; }
    if (url.pathname === '/draft.json') { reply.setHeader('Content-Type', 'application/json'); reply.end(JSON.stringify(config)); return; }
    if (url.pathname === '/prepare-page.mjs') { reply.setHeader('Content-Type', 'text/javascript'); reply.end(await fs.readFile(new URL('./prepare-page.mjs', import.meta.url))); return; }
    for (const [prefix, directory] of [['/three/', path.join(path.resolve(flags.map), 'node_modules/three')], ['/shared/', path.resolve('packages/runub-characters/src')]]) {
      if (!url.pathname.startsWith(prefix)) continue;
      const file = path.resolve(directory, decodeURIComponent(url.pathname.slice(prefix.length)));
      if (!file.startsWith(directory + path.sep) || !/\.(mjs|js)$/.test(file)) break;
      reply.setHeader('Content-Type', 'text/javascript'); reply.end(await fs.readFile(file)); return;
    }
    reply.writeHead(404); reply.end();
  } catch { reply.writeHead(500); reply.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.RUNUB_CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => window.publishPreparation || window.publishPreparationError);
  const data = await page.evaluate(() => ({ result: window.publishPreparation, error: window.publishPreparationError }));
  ensure(!data.error, 'EXPORT_FAILED', 'Original-engine asset preparation failed');
  const prepared = prepareCharacterRelease({ characters: [config], costumes: options.costume, releaseId: flags['release-id'],
    thumbnails: new Map([[config.id, Buffer.from(data.result.thumbnail.split(',')[1], 'base64')]]),
    staticPreviews: new Map([[config.id, Buffer.from(data.result.staticGlb, 'base64')]]) });
  let release = { ...await validatePublishedGraph(prepared.pointer.catalog, async key => prepared.objects.get(key)?.bytes), pointer: prepared.pointer };
  if (flags.base) release = await mergeRelease(await loadRelease(flags.base), release, flags['release-id']);
  await writeRelease(flags.out, release, { sourceEngineSha256: provenance.files['src/model.ts'].sourceSha256, freshAssets: true,
    draftSha256: sha256(encodeJson(config)), liveCharactersDuringExport: 1, drawCalls: data.result.drawCalls, triangles: data.result.triangles });
  const entry = release.summaries.find(item => item.characterId === config.id);
  const receipt = { format: 'nudel-publish-receipt-v1', characterId: config.id, draftSha256: sha256(encodeJson(config)),
    assetVersion: entry.assetVersion, engineProfile: 'runub-procedural-v1', animations: ['idle', 'walk', 'run', 'celebrate'],
    status: 'local-validated', catalogSha256: release.pointer.catalog.sha256, thumbnail: data.result.thumbnail, cloudflarePublished: false };
  await fs.writeFile(path.join(flags.out, 'lab-receipt.json'), JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify({ prepared: config.id, assetVersion: entry.assetVersion, ...release.report, output: flags.out, cloudflarePublished: false }));
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
