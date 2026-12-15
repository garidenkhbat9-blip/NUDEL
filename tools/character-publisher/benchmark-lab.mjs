import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [lab, map, output] = process.argv.slice(2);
if (!lab || !map || !output) throw new Error('Usage: benchmark-lab.mjs <lab> <map> <output.json>');
const { createServer } = await import(pathToFileURL(path.join(lab, 'node_modules/vite/dist/node/index.js')));
const { chromium } = await import(pathToFileURL(path.join(map, 'node_modules/playwright/index.mjs')));
const server = await createServer({ root: lab, configFile: false, cacheDir: path.resolve('dist/character-step3/vite-cache'),
  server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'local-measurement-only', enforce: 'pre', transform(code, id) {
    if (id.replaceAll('\\', '/').endsWith('/src/main.ts')) return code + '\nwindow.__labStats = () => ({memory: {...renderer.info.memory}, programs: renderer.info.programs.length, characters: scene.children.filter(o => o.name.startsWith("RunUB ")).length});';
  } }] });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const started = performance.now(); await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__labStats && document.querySelectorAll('.card-portrait').length > 0);
  const startupMs = performance.now() - started;
  const ids = await page.locator('[data-preset]').evaluateAll(elements => elements.map(element => element.dataset.preset));
  const switchOne = async id => page.evaluate(async id => {
    const start = performance.now(); document.querySelector(`[data-preset="${id}"]`).click();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); return performance.now() - start;
  }, id);
  for (const id of ids) await switchOne(id); // Warm shaders before retained-resource comparison.
  const session = await page.context().newCDPSession(page);
  await session.send('HeapProfiler.collectGarbage');
  const beforeHeap = await session.send('Runtime.getHeapUsage'), before = await page.evaluate(() => window.__labStats());
  const switches = [];
  for (let i = 0; i < 96; i++) switches.push(await switchOne(ids[i % ids.length]));
  const frames = await page.evaluate(() => new Promise(resolve => {
    const values = []; let last = performance.now();
    const sample = time => { values.push(time - last); last = time; if (values.length < 180) requestAnimationFrame(sample); else resolve(values.slice(1)); };
    requestAnimationFrame(sample);
  }));
  await session.send('HeapProfiler.collectGarbage');
  const afterHeap = await session.send('Runtime.getHeapUsage'), after = await page.evaluate(() => window.__labStats());
  const percentile = (values, fraction) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * fraction)];
  const report = { environment: 'desktop headless Chrome, 390x844 viewport, local Vite dev server; NOT Android/iOS', startupMs,
    frameP50Ms: percentile(frames, .5), frameP95Ms: percentile(frames, .95), estimatedFps: 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length),
    switchP50Ms: percentile(switches, .5), switchP95Ms: percentile(switches, .95), switches: switches.length,
    before, after, beforeHeap, afterHeap, errors };
  await fs.mkdir(path.dirname(output), { recursive: true }); await fs.writeFile(output, JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
} finally { await browser?.close(); await server.close(); }
