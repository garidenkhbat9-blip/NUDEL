import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createExpression, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { ENVIRONMENT_THEMES, autoPhase, type EnvironmentKey } from '../src/environment-theme';
import { environmentPaint, styleEnvironment } from '../src/environment-style';
import { buildingFamilyExpression, materialIndex } from '../src/buildings/building-style';

test('all generated styles validate and preserve source, geometry filters and road widths', async () => {
  const base = JSON.parse(await readFile('scripts/style-base.json', 'utf8'));
  for (const key of Object.keys(ENVIRONMENT_THEMES) as EnvironmentKey[]) {
    const style = styleEnvironment(base, key);
    expect(validateStyleMin(style).map(error => error.message)).toEqual([]);
    expect(style.sources).toEqual(base.sources);
    expect(new Set(style.layers.map(layer => layer.id)).size).toBe(style.layers.length);
    for (const original of base.layers) {
      const styled = style.layers.find(layer => layer.id === original.id)!;
      expect(styled.filter).toEqual(original.filter);
      if (original.type === 'line') expect(styled.paint?.['line-width']).toEqual(original.paint?.['line-width']);
    }
    // The generated base styles are the Neon themes, so the first paint is already Neon.
    {
      expect(JSON.parse(await readFile(`public/styles/${key.split('-')[1]}.json`, 'utf8'))).toEqual(style);
    }
  }
});

test('real tile classes distinguish vegetation, urban surfaces, paved paths, earth and water', () => {
  for (const key of Object.keys(ENVIRONMENT_THEMES) as EnvironmentKey[]) {
    const theme = ENVIRONMENT_THEMES[key];
    const evaluate = (sourceLayer: string, type: 'fill' | 'line', properties: Record<string, unknown>) => {
      const patch = environmentPaint({ id: 'test', type, source: 'openmaptiles', 'source-layer': sourceLayer }, key);
      const value = patch[`${type}-color`];
      if (typeof value === 'string') return value;
      const compiled = createExpression(value, `layers.test.paint.${type}-color`);
      expect(compiled.result).toBe('success');
      if (compiled.result !== 'success') throw Error('Invalid expression');
      return compiled.value.evaluate({ zoom: 16 }, { type: 'Polygon', properties });
    };
    expect(evaluate('landcover', 'fill', { class: 'grass', subclass: 'park' })).toBe(theme.green.park);
    expect(evaluate('landcover', 'fill', { class: 'grass', subclass: 'garden' })).toBe(theme.green.garden);
    expect(evaluate('landcover', 'fill', { class: 'wood', subclass: 'forest' })).toBe(theme.green.forest);
    expect(evaluate('landcover', 'fill', { class: 'sand' })).toBe(theme.ground.dry);
    expect(evaluate('landuse', 'fill', { class: 'school' })).toBe(theme.ground.urban);
    expect(evaluate('landuse', 'fill', { class: 'playground' })).toBe(theme.ground.recreation ?? theme.ground.dry);
    expect(evaluate('transportation', 'fill', { class: 'path', surface: 'paved' })).toBe(theme.road.pedestrian);
    expect(evaluate('transportation', 'line', { class: 'path', surface: 'unpaved' })).toBe(theme.ground.soil);
    expect(evaluate('transportation', 'line', { class: 'primary', surface: 'paved' })).toBe(theme.road.major);
    expect(evaluate('water', 'fill', { class: 'river' })).toBe(theme.water.river);
    expect(evaluate('water', 'fill', { class: 'pond' })).toBe(theme.water.pond);
    expect(new Set([theme.ground.base, theme.green.park, theme.green.forest, theme.water.river, theme.road.major]).size).toBe(5);
  }
});

test('native and crown family identities agree for every tier, use and ID representation', () => {
  for (const key of Object.keys(ENVIRONMENT_THEMES) as EnvironmentKey[]) {
    const family = createExpression(buildingFamilyExpression(key), 'layers.test.family');
    expect(family.result).toBe('success');
    if (family.result !== 'success') return;
    for (const height of [3, 8, 12, 24, 45, 90]) for (const building of ['yes', 'office', 'warehouse', 'apartments']) {
      for (const id of [undefined, 0, ...Array.from({ length: 24 }, (_, i) => i + 1), 1100000001, 99999999999, 'way/abc123', '456']) {
        const properties = { height, building };
        expect(family.value.evaluate({ zoom: 14 }, { type: 'Polygon', properties, id })).toBe(materialIndex(properties, id, key));
        expect(family.value.evaluate({ zoom: 20 }, { type: 'Polygon', properties, id })).toBe(materialIndex(properties, id, key));
      }
    }
  }
  const names = ENVIRONMENT_THEMES['neon-day'].families.map(f => f.name);
  for (const theme of Object.values(ENVIRONMENT_THEMES)) expect(theme.families.map(f => f.name)).toEqual(names);
});

test('Neon keeps the original family assignment in every tier', () => {
  for (const [height, slots] of [[8, [0, 5, 1, 3, 0, 4]], [24, [0, 3, 1, 5, 2, 4]], [90, [2, 2, 3, 2, 4, 0]]] as const) {
    for (const key of ['neon-day', 'neon-night'] as const) {
      expect(ENVIRONMENT_THEMES[key].familySlots).toBeUndefined();
      for (let id = 0; id < 60; id++) expect(materialIndex({ height }, id, key)).toBe(slots[id % 6]);
    }
  }
});

test('Normal is gone: only the two Neon themes exist', () => {
  expect(Object.keys(ENVIRONMENT_THEMES).sort()).toEqual(['neon-day', 'neon-night']);
});

test('Auto uses Ulaanbaatar time across both daily boundaries', () => {
  expect(autoPhase(new Date('2026-10-25T22:59:00Z'))).toBe('night');
  expect(autoPhase(new Date('2026-10-25T23:00:00Z'))).toBe('day');
  expect(autoPhase(new Date('2026-10-26T10:59:00Z'))).toBe('day');
  expect(autoPhase(new Date('2026-10-26T11:00:00Z'))).toBe('night');
});
