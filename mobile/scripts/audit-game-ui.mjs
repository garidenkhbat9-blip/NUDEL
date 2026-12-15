import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = await import(pathToFileURL('C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs'));
const phase = process.argv[2] ?? 'after';
const output = `dist/step41/${phase}`;
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(30000);
await page.addInitScript(() => { window.__viewerEvents = []; window.addEventListener('message', event => { try { const data = JSON.parse(event.data); if (data.version === 1 && data.session) window.__viewerEvents.push(data); } catch {} }); });
const base = process.env.NUDEL_TEST_URL ?? 'http://127.0.0.1:8086';
const report = { phase, errors, navigationMs: [], measurements: 'Desktop Chrome dev server; not native device or production cold startup.' };
const shot = name => page.screenshot({ path: `${output}/${name}.png` });
const wait = ms => page.waitForTimeout(ms);
async function ready() { await page.waitForFunction(() => window.__viewerEvents.some(e => e.type === 'applied')); }
async function stats() {
  const frame = page.frames().find(f => f.url() === 'about:srcdoc');
  await page.evaluate(() => { window.__viewerEvents = window.__viewerEvents.filter(e => e.type !== 'stats'); });
  await frame.evaluate(() => window.__NUDEL_RECEIVE__(JSON.stringify({ type: 'inspect', version: 1, session: window.__SHOWROOM_SESSION__, requestId: 0 })));
  return page.evaluate(() => window.__viewerEvents.find(e => e.type === 'stats')?.metrics);
}
try {
  const start = Date.now(); await page.goto(`${base}/profile`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('tab', { name: 'Home', exact: true }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Main navigation"] img')].some(img => img.complete && img.naturalWidth > 0), { timeout: 120000 });
  await page.getByRole('tab', { name: 'Map', exact: true }).focus();
  await page.waitForFunction(() => { const plate = document.querySelector('[data-testid="bottom-nav-map"]')?.firstElementChild; return plate && getComputedStyle(plate.lastElementChild).borderTopWidth === '2px'; }, { timeout: 120000 });
  report.appShellReadyMs = Date.now() - start;
  await wait(1000); await shot('home');
  for (const name of ['Map', 'Run', 'Social', phase === 'before' ? 'Character' : 'ME']) {
    const now = Date.now(); await page.getByRole('tab', { name, exact: true }).click();
    await page.waitForFunction(label => document.querySelector(`[role="tab"][aria-label="${label}"]`)?.getAttribute('aria-selected') === 'true', name);
    report.navigationMs.push({ name, ms: Date.now() - now }); await wait(name === 'Map' ? 2500 : 650);
    if(name === 'ME' || name === 'Character') { await ready(); await wait(500); }
    await shot(name === 'ME' || name === 'Character' ? 'me' : name.toLowerCase());
  }
  await ready(); await page.getByTestId('bottom-nav').screenshot({ path: `${output}/navigation.png` });
  await wait(3000); report.initial = await stats();
  if (phase === 'after') await page.getByRole('button', { name: 'Characters', exact: true }).click();
  if(phase === 'after') await page.getByRole('textbox', { name: 'Search characters' }).scrollIntoViewIfNeeded();
  await shot('characters');
  for (let i=0;i<24;i++) {
    const before = await stats(); await page.getByRole('button', { name: 'Next runner', exact: true }).click();
    await page.waitForFunction(id => window.__viewerEvents.some(e => e.type === 'applied' && e.characterId !== id && e.requestId > 0), before.selection.characterId);
    await wait(90);
  }
  if (phase === 'after') { await page.getByRole('button', { name: 'Outfits', exact: true }).click(); await page.getByRole('button', { name: 'Wear runner', exact: true }).scrollIntoViewIfNeeded(); }
  else await page.getByRole('button', { name: 'Wear runner', exact: true }).scrollIntoViewIfNeeded();
  await shot('outfits');
  if (phase === 'after') await page.getByRole('button', { name: 'Animations', exact: true }).click();
  await page.getByRole('button', { name: 'Preview Celebrate animation', exact: true }).click(); await wait(300); await shot('animations');
  await page.getByRole('button', { name: 'Preview Idle animation', exact: true }).click();
  await page.getByTestId('runner-viewport').scrollIntoViewIfNeeded(); await wait(3000); report.final = await stats();
  assert.equal(report.final.rigs,1); assert.deepEqual(report.final.memory,report.initial.memory);
  await fs.writeFile(`${output}/report.json`, JSON.stringify(report,null,2));
  console.log(JSON.stringify({phase,errors,appShellReadyMs:report.appShellReadyMs,navigationMs:report.navigationMs,fps:report.final.fps,startupMs:report.initial.startupMs,switches:report.final.switches},null,2));
} catch(error) { await shot('failure').catch(()=>{}); console.error(JSON.stringify({ errors, message: error.message })); throw error; } finally { await browser.close(); }
