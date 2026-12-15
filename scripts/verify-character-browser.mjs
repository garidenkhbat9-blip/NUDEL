// Offline browser QA/export. Reads the original projects; serves only allowlisted
// character sources and Three.js, on a temporary loopback port. Never touches the map.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import ts from 'typescript';

const [lab, map] = process.argv.slice(2);
if (!lab || !map) throw new Error('Usage: node scripts/verify-character-browser.mjs <lab> <map>');
const { chromium } = await import(pathToFileURL(path.join(map, 'node_modules/playwright/index.mjs')));
const output = new URL('../dist/character-step1/', import.meta.url);
for (const folder of ['portraits', 'glb']) await fs.mkdir(new URL(folder + '/', output), { recursive: true });

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/') {
      const revision = url.searchParams.get('revision') === '180' ? '180' : '186';
      response.setHeader('Content-Type', 'text/html');
      response.end(`<body><script type="importmap">${JSON.stringify({ imports: {
        three: `/three${revision}/build/three.module.js`, 'three/addons/': `/three${revision}/examples/jsm/`,
      } })}</script><script type="module" src="/harness.mjs"></script></body>`);
      return;
    }
    if (url.pathname === '/harness.mjs') {
      response.setHeader('Content-Type', 'text/javascript');
      response.end(await fs.readFile(new URL('../tests/characters/browser-harness.mjs', import.meta.url)));
      return;
    }
    const source = /^\/original\/(model|characters)\.mjs$/.exec(url.pathname);
    if (source) {
      const input = await fs.readFile(path.join(lab, 'src', source[1] + '.ts'), 'utf8');
      response.setHeader('Content-Type', 'text/javascript');
      response.end(ts.transpileModule(input, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText);
      return;
    }
    const routes = [
      ['/shared/', path.resolve('packages/runub-characters/src')],
      ['/three180/', path.join(lab, 'node_modules/three')],
      ['/three186/', path.join(map, 'node_modules/three')],
    ];
    for (const [prefix, root] of routes) if (url.pathname.startsWith(prefix)) {
      const file = path.resolve(root, decodeURIComponent(url.pathname.slice(prefix.length)));
      if (!file.startsWith(path.resolve(root) + path.sep) || !/\.(mjs|js)$/.test(file)) break;
      response.setHeader('Content-Type', 'text/javascript'); response.end(await fs.readFile(file)); return;
    }
    response.writeHead(404); response.end();
  } catch (error) { response.writeHead(500); response.end(String(error)); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.RUNUB_CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
  const report = [];
  const pixelsByRevision = [];
  for (const revision of ['180', '186']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 650 } });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?revision=${revision}`);
    await page.waitForFunction(() => window.characterAudit || window.characterAuditError, undefined, { timeout: 120000 });
    const result = await page.evaluate(() => ({ result: window.characterAudit, error: window.characterAuditError }));
    assert.equal(result.error, undefined); assert.deepEqual(errors, []);
    const { rows, pixels } = result.result;
    pixelsByRevision.push(pixels);
    for (const row of rows) {
      assert.equal(row.pixelDifferences, 0, `${row.id} r${revision} visual parity`);
      assert.equal(row.clips, 0); assert.equal(row.roundTripMeshes, row.meshes);
      if (revision === '186') {
        await fs.writeFile(new URL(`portraits/${row.id}.png`, output), Buffer.from(row.png.split(',')[1], 'base64'));
        await fs.writeFile(new URL(`glb/${row.id}.glb`, output), Buffer.from(row.glb, 'base64'));
      }
      delete row.png; delete row.glb;
    }
    report.push({ revision, rows, errors });
    await page.screenshot({ path: fileURLToPath(new URL(`lineup-r${revision}.png`, output)), fullPage: true });
    await page.close();
  }
  let changedChannels = 0, maximumDifference = 0, totalDifference = 0;
  for (let i = 0; i < pixelsByRevision[0].length; i++) {
    const difference = Math.abs(pixelsByRevision[0][i] - pixelsByRevision[1][i]);
    if (difference) changedChannels++;
    totalDifference += difference; maximumDifference = Math.max(maximumDifference, difference);
  }
  const crossVersion = { changedChannels, maximumDifference, meanAbsoluteDifference: totalDifference / pixelsByRevision[0].length };
  await fs.writeFile(new URL('browser-report.json', output), JSON.stringify({ report, crossVersion }, null, 2));
  console.log(JSON.stringify({ revisions: report.map(r => r.revision), presets: 12, animations: 4, sourceParity: 'pixel identical within each version', crossVersion, exportedStaticGlbs: 12 }));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
