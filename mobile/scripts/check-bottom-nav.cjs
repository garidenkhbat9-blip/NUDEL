// Browser regression check against the real Expo app. Start Expo web first.
// Requires Playwright, locally or via NUDEL_PLAYWRIGHT_MODULE (no app dependency).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.NUDEL_PLAYWRIGHT_MODULE || 'C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright');
const base = process.env.NUDEL_TEST_URL || 'http://127.0.0.1:8086';
const output = path.resolve('.expo/nav-refinement');
const tabs = [['Home', '/profile'], ['Map', '/'], ['Run', '/run'], ['ME', '/runner'], ['Social', '/social']];

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.RUNUB_CHROME ?? 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  const nav = page.getByRole('tablist', { name: 'Main navigation', exact: true });
  const button = name => nav.getByRole('tab', { name, exact: true });
  async function selected(name, route) {
    await page.waitForFunction(({ name, route }) => {
      const list = document.querySelector('[aria-label="Main navigation"]');
      return location.pathname === route && list?.querySelector(`[aria-label="${name}"]`)?.getAttribute('aria-selected') === 'true';
    }, { name, route });
    assert.equal(await nav.locator('[aria-selected="true"]').count(), 1);
  }
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await selected('Map', '/');
    assert.equal(await nav.count(), 1);
    assert.equal(await nav.getByRole('tab').count(), 5);
    // A server-rendered link can be visible before hydration. Wait for its React
    // focus handler to render the accessibility ring before testing navigation.
    await button('Map').focus();
    await page.waitForFunction(() => {
      const plate = document.querySelector('[data-testid="bottom-nav-map"]')?.firstElementChild;
      return plate && getComputedStyle(plate.lastElementChild).borderTopWidth === '2px';
    });
    const map = await page.locator('iframe[title="RunUB interactive 3D city"]').elementHandle();
    assert.ok(map, 'Real map iframe exists');
    const mapSource = await map.getAttribute('src');

    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      for (const [name, route] of tabs) {
        await button(name).click();
        await selected(name, route);
        await page.waitForTimeout(650); // Let the actual spring settle before measuring.
        const geometry = await nav.evaluate(list => Array.from(list.children).map(target => {
          const rect = target.getBoundingClientRect();
          const plate = target.firstElementChild.getBoundingClientRect();
          const transform = getComputedStyle(target.firstElementChild).transform;
          return { name: target.getAttribute('aria-label'), selected: target.getAttribute('aria-selected'),
            target: { x: rect.x, width: rect.width, height: rect.height },
            plate: { x: plate.x, right: plate.right, top: plate.top, bottom: plate.bottom }, transform };
        }));
        for (const item of geometry) {
          assert.ok(item.target.width >= 44 && item.target.height >= 44, `${width}: touch target ${item.name}`);
          assert.ok(item.plate.x >= 0 && item.plate.right <= width, `${width}: horizontal clipping ${item.name}`);
          assert.ok(item.plate.top >= 0 && item.plate.bottom <= 844, `${width}: vertical clipping ${item.name}`);
        }
        for (let i = 1; i < geometry.length; i++) {
          assert.ok(geometry[i - 1].plate.right <= geometry[i].plate.x + 0.1, `${width}: plates overlap`);
        }
        const active = geometry.find(item => item.selected === 'true');
        assert.match(active.transform, /matrix\(1\.08, 0, 0, 1\.1, 0, -(12|14)\)/);
        await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Main navigation"] img')]
          .every(image => image.complete && image.naturalWidth > 0));
        if (width === 320 || width === 390) {
          await page.getByTestId('bottom-nav').screenshot({ path: path.join(output, `${width}-${name.toLowerCase()}.png`) });
        }
      }
      console.log(`PASS ${width}dp: five routes, selection, spring endpoint, images, targets and non-overlap`);
    }

    await button('Map').click();
    await selected('Map', '/');
    const resumedMap = page.locator('iframe[title="RunUB interactive 3D city"]');
    await resumedMap.waitFor();
    assert.equal(await resumedMap.getAttribute('src'), mapSource);
    await page.getByRole('button', { name: 'Гүйлт эхлүүлэх', exact: true }).click();
    await selected('Run', '/run');
    await page.getByRole('tab', { name: 'Instrument', exact: true }).click();
    await button('Map').click();
    await button('Run').click();
    assert.equal(await page.getByRole('tab', { name: 'Instrument', exact: true }).getAttribute('aria-selected'), 'true');
    await button('ME').click();
    await page.getByRole('button', { name: 'Animations', exact: true }).click();
    await page.getByRole('button', { name: 'Preview Run animation', exact: true }).click();
    await button('Map').click();
    await button('ME').click();
    assert.equal(await page.getByRole('button', { name: 'Preview Run animation', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('iframe[title="RunUB interactive 3D city"]').count(), 0);
    console.log('PASS programmatic navigation, unchanged Map source, inactive-map suspension, and preview state retention');

    await nav.evaluate(list => {
      const targets = Array.from(list.querySelectorAll('[role="tab"]'));
      for (let i = 0; i < 30; i++) targets[i % 5].click();
    });
    await selected('Social', '/social');
    await button('Map').click();
    await selected('Map', '/');
    await button('Run').click();
    await selected('Run', '/run');
    await page.goBack();
    await selected('Map', '/');
    console.log('PASS rapid repeated selection and browser back');

    for (const [name, route] of tabs) {
      await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      await selected(name, route);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await button('Run').click();
    await selected('Run', '/run');
    await page.waitForTimeout(100);
    assert.equal(await button('Run').evaluate(el => getComputedStyle(el.firstElementChild).transform), 'matrix(1.08, 0, 0, 1.1, 0, -14)');
    await button('Map').focus();
    await page.keyboard.press('Enter');
    await selected('Map', '/');
    console.log('PASS all direct URLs, reduced motion and keyboard activation');
    // SDK 58 Expo Router's WebSafeAreaProvider supplies ZERO_INSETS explicitly.
    // Browser notch emulation cannot validate the separate native provider.
    assert.equal(await page.getByTestId('bottom-nav').evaluate(el => getComputedStyle(el).paddingBottom), '8px');
    console.log('PASS web safe-area fallback. Nonzero native insets require an iOS/Android device.');
    assert.deepEqual(errors, [], 'No app JavaScript errors');
  } finally {
    await page.screenshot({ path: path.join(output, 'last-screen.png') }).catch(() => {});
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
