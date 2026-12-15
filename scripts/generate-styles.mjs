import fs from 'node:fs/promises';
import { styleEnvironment } from '../src/environment-style.ts';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

// Node 22.18+/24 runs the same erasable TS tokens as Vite. Pinned Liberty
// topology preserves source definitions, filters, widths and layer ordering.
// Regeneration is offline. Updating upstream topology is an explicit operation.
const baseFile = new URL('./style-base.json', import.meta.url);
if (process.argv.includes('--refresh-base')) {
  const response = await fetch('https://tiles.openfreemap.org/styles/liberty');
  if (!response.ok) throw new Error('Style fetch failed: ' + response.status);
  const original = await response.json();
  const absolute = value => typeof value === 'string' && !/^(https?:|mapbox:)/.test(value)
    ? new URL(value, 'https://tiles.openfreemap.org/styles/liberty/').href.replace(/%7B/gi, '{').replace(/%7D/gi, '}') : value;
  if (typeof original.sprite === 'string') original.sprite = absolute(original.sprite);
  if (Array.isArray(original.sprite)) original.sprite = original.sprite.map(sprite => ({ ...sprite, url: absolute(sprite.url) }));
  original.glyphs = absolute(original.glyphs);
  for (const source of Object.values(original.sources)) {
    if (source.url) source.url = absolute(source.url);
    if (source.tiles) source.tiles = source.tiles.map(absolute);
  }
  await fs.writeFile(baseFile, JSON.stringify(original, null, 2) + '\n');
}
const original = JSON.parse(await fs.readFile(baseFile, 'utf8'));
for (const phase of ['day', 'night']) {
  const style = styleEnvironment(original, 'normal-' + phase);
  const errors = validateStyleMin(style);
  if (errors.length) throw new Error(errors.map(error => error.message).join('\n'));
  const output = new URL('../public/styles/' + phase + '.json', import.meta.url);
  await fs.writeFile(output, JSON.stringify(style, null, 2) + '\n');
  console.log('Generated ' + phase + ' from shared environment tokens');
}
