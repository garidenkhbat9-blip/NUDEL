// Browser regression check using the local panel template and the original Lab.
// Vite transforms are in memory; neither external project's source is written.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const [labArg, mapArg, draftPath, receiptPath, outputArg] = process.argv.slice(2);
if (!outputArg) throw new Error('Usage: verify-lab-panel.mjs <lab> <map> <draft.json> <receipt.json> <output-directory>');
const lab = path.resolve(labArg), map = path.resolve(mapArg), output = path.resolve(outputArg);
const draft = JSON.parse(await fs.readFile(draftPath, 'utf8'));
const receipt = JSON.parse(await fs.readFile(receiptPath, 'utf8'));
const { createServer } = await import(pathToFileURL(path.join(lab, 'node_modules/vite/dist/node/index.js')));
const { chromium } = await import(pathToFileURL(path.join(map, 'node_modules/playwright/index.mjs')));
await fs.mkdir(output, { recursive: true });
const server = await createServer({ root: lab, configFile: false, cacheDir: path.join(output, 'vite-cache'),
  server: { host: '127.0.0.1', port: 0 }, plugins: [{ name: 'review-local-publishing-panel', enforce: 'pre', async load(id) {
    if (id === path.join(lab, 'src/publish-panel.ts').replaceAll('\\', '/')) return fs.readFile(new URL('./lab-ui/publish-panel.ts.txt', import.meta.url), 'utf8');
    if (id === path.join(lab, 'src/publish-panel.css').replaceAll('\\', '/')) return fs.readFile(new URL('./lab-ui/publish-panel.css', import.meta.url), 'utf8');
  } }] });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.RUNUB_CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(config => localStorage.setItem('runub-active-runner', JSON.stringify(config)), draft.character);
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('#publishCharacterButton').click();
  // The original editor limits imported IDs to 32 characters; the panel accepts 64.
  await page.locator('.publish-id').fill(draft.character.id);
  await page.waitForFunction(() => document.querySelector('.publish-status')?.textContent.includes('Draft ready'));
  const downloadPending = page.waitForEvent('download');
  await page.locator('.publish-export').click();
  const download = await downloadPending;
  const exported = path.join(output, 'exported-draft.json'); await download.saveAs(exported);
  assert.deepEqual(JSON.parse(await fs.readFile(exported, 'utf8')), draft);
  const upload = value => page.locator('.publish-receipt').setInputFiles({ name: 'receipt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
  await upload(receipt);
  await page.waitForFunction(version => document.querySelector('.publish-version')?.textContent === version, receipt.assetVersion);
  const chooserPending = page.waitForEvent('filechooser');
  await page.locator('.publish-load-receipt').focus();
  await page.keyboard.press('Enter');
  await chooserPending;
  await page.screenshot({ path: path.join(output, 'panel-phone.png') });
  assert.equal(await page.locator('.publish-dialog').evaluate(element => element.scrollWidth <= element.clientWidth), true, 'Dialog must not overflow horizontally');
  await page.setViewportSize({ width: 1280, height: 900 });
  const box = await page.locator('.publish-dialog').boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - 640) < 2 && Math.abs(box.y + box.height / 2 - 450) < 2, 'Dialog must be centered despite the Lab CSS reset');
  await page.screenshot({ path: path.join(output, 'panel-desktop.png') });
  await upload({ ...receipt, draftSha256: '0'.repeat(64) });
  await page.waitForFunction(() => document.querySelector('.publish-status')?.textContent.includes('does not match'));
  // Hold receipt I/O while the author edits the ID. An old result must never mark
  // the changed draft validated or replace its current readiness/error message.
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise(resolve => { window.releaseReceiptRead = resolve; });
      return read.call(this);
    };
  });
  await upload(receipt);
  await page.waitForFunction(() => typeof window.releaseReceiptRead === 'function');
  await page.locator('.publish-id').fill('changed-during-validation');
  await page.evaluate(() => window.releaseReceiptRead());
  await page.waitForFunction(() => document.querySelector('.publish-receipt').value === '');
  assert.equal(await page.locator('.publish-version').textContent(), 'Pending CLI validation');
  assert.match(await page.locator('.publish-status').textContent(), /Draft ready/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#publishCharacterButton').evaluate(element => element === document.activeElement), true);
  assert.deepEqual(errors, []);
  const report = { passed: true, checks: ['draft export', 'matching receipt', 'mismatched receipt', 'stale receipt after editing', 'phone width', 'centered dialog', 'keyboard receipt picker', 'escape and focus restoration'], errors };
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally { await browser?.close(); await server.close(); }
