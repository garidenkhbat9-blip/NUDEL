// Browser integration and resource checks against the actual Expo route.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.NUDEL_PLAYWRIGHT_MODULE ?? 'C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs'));
const base = process.env.NUDEL_TEST_URL ?? 'http://127.0.0.1:8086';
const output = 'dist/step41/regression';
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
const errors = [], consoleErrors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.setDefaultTimeout(20000);
await page.addInitScript(() => {
  window.__viewerEvents = [];
  window.addEventListener('message', event => {
    if (typeof event.data !== 'string') return;
    try {
      const data = JSON.parse(event.data);
      if (data.version === 1 && data.session) { window.__viewerEvents.push(data); if (window.__viewerEvents.length > 500) window.__viewerEvents.shift(); }
    } catch { /* Other app messages. */ }
  });
});
try {
  await page.goto(`${base}/runner`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('button', { name: 'Use this runner', exact: true }).waitFor();
  await page.locator('iframe[title="Interactive 3D runner"]').waitFor();
  if (process.argv.includes('--probe')) {
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${output}/probe.png`, fullPage: true });
    console.log(JSON.stringify(await page.getByRole('button', { name: 'Use this runner', exact: true }).evaluate(el => { const rows=[]; for(let current=el;current;current=current.parentElement){const s=getComputedStyle(current); rows.push({tag:current.tagName,cls:current.className,h:current.clientHeight,sh:current.scrollHeight,flex:s.flex,min:s.minHeight,overflow:s.overflowY});} return rows; }),null,2));
    console.log(JSON.stringify({ text: await page.locator('body').innerText(), errors, consoleErrors, layout: await page.evaluate(() => [...document.querySelectorAll('div')].filter(el => el.scrollHeight > el.clientHeight + 20).map(el => ({ class: el.className, scrollHeight: el.scrollHeight, height: el.clientHeight, overflow: getComputedStyle(el).overflowY, rect: el.getBoundingClientRect().toJSON() }))) }, null, 2));
  } else if (process.argv.includes('--resilience')) {
    await resilience();
  } else {
    await run();
  }
} catch (error) {
  await page.screenshot({ path: `${output}/failure.png`, fullPage: true });
  console.error(JSON.stringify({ errors, consoleErrors, text: await page.locator('body').innerText() }, null, 2));
  throw error;
} finally { await browser.close(); }

async function run() {
  const report = { checks: [], errors, consoleErrors };
  const check = name => { report.checks.push(name); console.log(name); };
  async function ready() {
    await page.waitForFunction(() => [...document.querySelectorAll('[role="button"]')].some(el => el.getAttribute('aria-label') === 'Use this runner' && el.getAttribute('aria-disabled') !== 'true') || [...document.querySelectorAll('[role="button"]')].some(el => el.getAttribute('aria-label') === '✓ Equipped'));
  }
  function frame() { return page.frames().find(f => f.url() === 'about:srcdoc'); }
  async function stats() {
    await page.evaluate(() => { window.__viewerEvents = window.__viewerEvents.filter(e => e.type !== 'stats'); });
    await frame().evaluate(() => window.__NUDEL_RECEIVE__(JSON.stringify({ type: 'inspect', version: 1, session: window.__SHOWROOM_SESSION__, requestId: 0 })));
    await page.waitForFunction(() => window.__viewerEvents.some(e => e.type === 'stats'));
    return page.evaluate(() => window.__viewerEvents.find(e => e.type === 'stats').metrics);
  }
  await ready();
  await page.screenshot({ path: `${output}/showroom-390.png`, fullPage: true });
  const initial = await stats();
  assert.equal(initial.rigs, 1); assert.ok(initial.meshes > 40);
  check('Real single-character viewer initialized');
  const ids = [];
  for (let i = 0; i < 12; i++) {
    const current = await stats(); ids.push(current.selection.characterId);
    assert.equal(current.rigs, 1); assert.ok(current.meshes > 40);
    await page.getByTestId('runner-viewport').screenshot({ path: `${output}/runner-${current.selection.characterId}.png` });
    await page.getByRole('button', { name: 'Next runner', exact: true }).click(); await ready();
  }
  assert.equal(new Set(ids).size, 12); assert.ok(!ids.includes('publishing-review-runner'));
  check('All 12 originals render; review fixture excluded');
  const motionFrames = [];
  await page.getByRole('button', { name: 'Animations', exact: true }).click();
  for (const motion of ['Idle', 'Walk', 'Run', 'Celebrate']) {
    await page.getByRole('button', { name: `Preview ${motion} animation`, exact: true }).click();
    await page.getByTestId('runner-viewport').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    const a = await stats(); await page.waitForTimeout(200); const b = await stats();
    assert.equal(b.animation, motion.toLowerCase()); assert.ok(b.frameCount > a.frameCount); assert.notDeepEqual(a.pose, b.pose);
    motionFrames.push({ motion, poseA: a.pose, poseB: b.pose });
  }
  check('All four procedural motions advance without rebuilding');
  await page.getByRole('button', { name: 'Preview Idle animation', exact: true }).click();
  const beforeDrag = await stats();
  await page.getByTestId('runner-viewport').scrollIntoViewIfNeeded();
  const bounds = await page.locator('iframe[title="Interactive 3D runner"]').boundingBox();
  await page.mouse.move(bounds.x + 100, bounds.y + 140); await page.mouse.down();
  for (let i = 0; i < 10; i++) { await page.mouse.move(bounds.x + 100 + i * 10, bounds.y + 140); await page.waitForTimeout(50); }
  await page.mouse.up(); await page.waitForTimeout(300);
  const afterDrag = await stats(); assert.ok(Math.abs(afterDrag.yaw - beforeDrag.yaw) > .5); assert.equal(afterDrag.selection.characterId, beforeDrag.selection.characterId);
  await frame().evaluate(() => {
    const canvas = document.querySelector('canvas');
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 220, clientY: 140, pointerId: 1, isPrimary: true }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 100, clientY: 140, pointerId: 1, isPrimary: true }));
  });
  await ready();
  await page.waitForFunction(id => window.__viewerEvents.some(e => e.type === 'applied' && e.characterId !== id), beforeDrag.selection.characterId);
  check('Slow drag rotates; quick horizontal swipe selects');
  const resources = [];
  await page.getByRole('button', { name: 'Outfits', exact: true }).click();
  for (let character = 0; character < 12; character++) {
    for (const outfit of ['runner', 'hoodie', 'armor', 'jacket', 'suit', 'ninja', 'skirt', 'captain']) {
      await page.getByRole('button', { name: `Wear ${outfit}`, exact: true }).click(); await ready();
      const current = await stats(); assert.equal(current.selection.outfitId, outfit); assert.equal(current.rigs, 1);
      resources.push(current);
    }
    await page.getByRole('button', { name: 'Next runner', exact: true }).click(); await ready();
  }
  const final = await stats();
  assert.equal(final.memory.geometries, initial.memory.geometries); assert.equal(final.memory.textures, initial.memory.textures);
  assert.ok(final.programs <= initial.programs + 1);
  check('96 outfit configurations rendered; GPU resources remain bounded');
  await page.getByRole('button', { name: 'Wear armor', exact: true }).click(); await ready();
  await page.getByRole('button', { name: 'Use this runner', exact: true }).click();
  await page.getByRole('button', { name: '✓ Equipped', exact: true }).waitFor();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nudel.equipped-runner.v1')));
  assert.equal(saved.selection.outfitId, 'armor'); assert.equal(saved.selection.animationId, 'idle');
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.getByRole('button', { name: '✓ Equipped', exact: true }).waitFor();
  assert.equal((await stats()).selection.characterId, saved.selection.characterId); assert.equal((await stats()).selection.outfitId, 'armor');
  check('Equipped identity and outfit restore after reload');
  const nav = page.getByRole('tablist', { name: 'Main navigation', exact: true });
  for (const [name, route] of [['Home','/profile'],['Run','/run'],['Social','/social'],['Map','/'],['ME','/runner']]) {
    await nav.getByRole('tab', { name, exact: true }).click();
    await page.waitForFunction(route => location.pathname === route, route);
    if (name !== 'ME') assert.equal(await page.locator('iframe[title="Interactive 3D runner"]').count(),0);
    if (name === 'Map') await page.locator('iframe[title="RunUB interactive 3D city"]').waitFor();
  }
  await page.getByRole('button', { name: '✓ Equipped', exact: true }).waitFor();
  assert.equal(await page.locator('iframe[title="RunUB interactive 3D city"]').count(), 0);
  await page.waitForTimeout(650);
  const transform = await page.getByTestId('bottom-nav-character').evaluate(el => getComputedStyle(el.firstElementChild).transform);
  assert.match(transform, /matrix\(1\.08, 0, 0, 1\.1, 0, -12\)/);
  check('All bottom tabs work; selected spring preserved; hidden 3D surfaces unmount');
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: `${output}/showroom-${width}.png`, fullPage: true });
  }
  check('320/390/430px layouts have no horizontal overflow');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(300);
  const paused = await stats(); await page.waitForTimeout(300); const still = await stats();
  assert.equal(paused.reduced,true); assert.equal(still.frameCount,paused.frameCount); assert.equal(still.frameScheduled,false);
  check('Reduced motion stops the animation loop');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'About the runner collection', exact: true }).click();
  await page.waitForTimeout(300); const hidden = await stats(); assert.equal(hidden.active,false); assert.equal(hidden.frameScheduled,false);
  check('Help overlay pauses the viewer');
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.getByRole('button', { name: '✓ Equipped', exact: true }).waitFor();
  await page.evaluate(() => { const saved = JSON.parse(localStorage.getItem('nudel.equipped-runner.v1')); saved.selection.characterId = 'missing-runner'; localStorage.setItem('nudel.equipped-runner.v1', JSON.stringify(saved)); });
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready();
  await page.getByText('Your saved runner has changed or left the collection. Choose one to equip again.', { exact: true }).waitFor();
  check('Missing saved identity falls back with an explicit message');
  await page.waitForTimeout(3000);
  report.performance = await stats(); report.resources = { initial, final, maximumGeometries: Math.max(...resources.map(m => m.memory.geometries)), maximumTextures: Math.max(...resources.map(m => m.memory.textures)) };
  report.ids = ids; report.motionFrames = motionFrames;
  assert.deepEqual(errors,[]);
  await fs.writeFile(`${output}/report.json`, JSON.stringify(report,null,2));
  console.log(JSON.stringify({ checks: report.checks.length, performance: report.performance, errors },null,2));
}

async function resilience() {
  const checks = [];
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll('[role="button"]')].some(el => el.getAttribute('aria-label') === 'Use this runner' && el.getAttribute('aria-disabled') !== 'true'));
  await ready();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) { if (key === 'nudel.equipped-runner.v1') throw new Error('Simulated quota'); return original.call(this,key,value); };
  });
  await page.getByRole('button', { name: 'Use this runner', exact: true }).click();
  await page.getByText('Your choice was not saved. Please try again.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '✓ Equipped', exact: true }).count(), 0);
  checks.push('Storage failure never reports Equipped');
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready();
  for (let i = 0; i < 25; i++) await page.getByRole('button', { name: 'Next runner', exact: true }).click();
  await ready();
  const visibleName = await page.locator('[role="heading"]').innerText();
  await page.getByRole('button', { name: 'Use this runner', exact: true }).click();
  await page.getByText(`${visibleName} is ready for your next adventure.`, { exact: true }).waitFor();
  checks.push('Rapid switching saves only the displayed runner');
  await page.getByTestId('runner-viewport').scrollIntoViewIfNeeded();
  const frame = page.frames().find(f => f.url() === 'about:srcdoc');
  await frame.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByRole('button', { name: 'Retry 3D preview', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Retry 3D preview', exact: true }).click();
  await page.waitForFunction(() => window.__viewerEvents.filter(e => e.type === 'ready').length >= 2);
  await page.waitForFunction(() => !document.body.textContent.includes('Finding your stride'));
  checks.push('WebGL context loss gives a retry and recreates the viewer');
  // A real Chromium touch stream exercises pointer capture and native browser gesture arbitration.
  const cdp = await page.context().newCDPSession(page);
  const rect = await page.locator('iframe[title="Interactive 3D runner"]').boundingBox();
  const nameBefore = await page.locator('[role="heading"]').innerText();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rect.x + 230, y: rect.y + 150 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: rect.x + 120, y: rect.y + 150 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(name => document.querySelector('[role="heading"]').textContent !== name, nameBefore);
  await ready(); checks.push('Chromium touch swipe changes the runner');
  await page.screenshot({ path: `${output}/touch-result.png` });
  const select = page.getByRole('button', { name: 'Use this runner', exact: true });
  await select.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/outfit-controls.png` });
  assert.deepEqual(errors, []);
  await fs.writeFile(`${output}/resilience.json`, JSON.stringify({ checks, errors, consoleErrors },null,2));
  console.log(JSON.stringify({ checks, errors },null,2));
}
