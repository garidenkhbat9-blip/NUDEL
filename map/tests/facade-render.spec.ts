import { test, expect } from '@playwright/test';

for (const neon of [false, true]) test(`real facade pixels keep narrow-wall rows, shrink distant panes and retain close-up detail (neon=${neon})`, async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/facade-check', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"></body>' }));
  await page.goto('/facade-check');
  const sample = async (width: number, height: number, name: string) => {
    const result = await page.evaluate(async ({ width, height, neon }) => {
      const { renderFacade } = await import('/tests/fixtures/facade-render.ts');
      return renderFacade(width, height, neon);
    }, { width, height, neon });
    await page.screenshot({ path: info.outputPath(`${name}.png`), clip: { x: 0, y: 0, width: 256, height: 256 } });
    return result;
  };
  const near = await sample(120, 220, 'near');
  const middle = await sample(60, 110, 'middle');
  const far = await sample(30, 55, 'far');
  const narrow = await sample(2, 180, 'narrow');
  const close = await sample(180, 620, 'close');
  console.log('Facade pixel samples:', JSON.stringify({ near, middle, far, narrow, close }));
  expect(near.rowBands).toBeGreaterThanOrEqual(17);
  expect(middle.rowBands).toBeGreaterThanOrEqual(17);
  expect(middle.maxRun).toBeLessThanOrEqual(Math.ceil(near.maxRun / 2) + 1);
  // At subpixel column spacing, panes correctly converge into filtered rows.
  // Their floor thickness and total coverage must shrink, not inflate.
  expect(far.maxRowRun).toBeLessThanOrEqual(Math.ceil(near.maxRowRun / 4) + 1);
  expect(far.mean).toBeLessThanOrEqual(near.mean + .03);
  expect(narrow.mean).toBeGreaterThan(.08);
  expect(narrow.rowBands).toBeGreaterThanOrEqual(17);
  expect(close.rowBands).toBeGreaterThanOrEqual(7);
  expect(close.lit).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});
