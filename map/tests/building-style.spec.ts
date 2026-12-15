import { test, expect } from '@playwright/test';
import { Color, createExpression } from '@maplibre/maplibre-gl-style-spec';
import { buildingHeight, buildingBase, buildingHeightExpression, buildingBaseExpression } from '../src/buildings/building-style';
import { BUILDING_PALETTES, buildingColorExpression, buildingMaterialColor, buildingVariant, buildingVariantExpression, buildingTier, buildingTierExpression } from '../src/buildings/building-style';
import { facadeGeometry } from '../src/buildings/building-facades';
import { roofCapHeightExpression } from '../src/buildings/building-style';
import { facadeRing } from '../src/buildings/building-geometry';

test('projection subdivisions collapse into real walls without removing concave footprint corners', () => {
  const corners = [[106.9, 47.9], [106.901, 47.9], [106.901, 47.901],
    [106.9005, 47.901], [106.9005, 47.9005], [106.9, 47.9005]];
  const subdivided = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length];
    return Array.from({ length: 60 }, (_, j) => [a[0] + (b[0] - a[0]) * j / 60, a[1] + (b[1] - a[1]) * j / 60]);
  });
  subdivided.push(subdivided[0]);
  expect(facadeRing(subdivided)).toEqual(corners);
  expect(facadeRing([...subdivided].reverse())).toHaveLength(corners.length);
});

test('facades offset outward for either winding and inward into courtyards, preserving elevated bases', () => {
  const outer = [[0, 0, 0], [20, 0, 0], [20, 0, 20], [0, 0, 20]];
  const hole = [[5, 0, 5], [15, 0, 5], [15, 0, 15], [5, 0, 15]];
  for (const reversed of [false, true]) {
    const geometry = facadeGeometry([outer, hole].map(ring => reversed ? [...ring].reverse() : ring), 12, 48, 42);
    const positions = geometry.getAttribute('position');
    expect(positions.count).toBe(8 * 6); // Two triangles per wall, independent of floors/windows.
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      expect([12, 48]).toContain(y);
      if (i < 24) expect(x < 0 || x > 20 || z < 0 || z > 20).toBe(true);
      else {
        expect(x).toBeGreaterThanOrEqual(5);
        expect(x).toBeLessThanOrEqual(15);
        expect(z).toBeGreaterThanOrEqual(5);
        expect(z).toBeLessThanOrEqual(15);
        expect((x > 5 && x < 15) || (z > 5 && z < 15)).toBe(true);
      }
    }
    geometry.dispose();
  }
});

test('window coordinates and occupancy continue around narrow tower facets', () => {
  // 29 cm facets used to be dropped by the 50 cm edge cutoff, leaving an
  // entire slender/curved tower without any facade geometry.
  const ring = Array.from({ length: 64 }, (_, i) => [3 * Math.cos(i * Math.PI / 32), 0, 3 * Math.sin(i * Math.PI / 32)]);
  const geometry = facadeGeometry([ring], 0, 90, 42);
  expect(geometry.getAttribute('position').count).toBe(64 * 6);
  const offsets = geometry.getAttribute('windowOffset');
  const uv = geometry.getAttribute('uv');
  const seeds = geometry.getAttribute('wallSeed');
  for (let wall = 1; wall < 64; wall++) {
    expect(offsets.getX(wall * 6)).toBeCloseTo(offsets.getX((wall - 1) * 6) + uv.getX((wall - 1) * 6 + 1), 4);
    expect(seeds.getX(wall * 6)).toBe(seeds.getX(0));
  }
  geometry.dispose();
});

test('native and custom heights agree for missing, malformed, and elevated buildings', () => {
  const height = createExpression(buildingHeightExpression(), 'height');
  const base = createExpression(buildingBaseExpression(), 'base');
  const roof = createExpression(roofCapHeightExpression(), 'roof');
  expect(height.result).toBe('success');
  expect(base.result).toBe('success');
  expect(roof.result).toBe('success');
  if (height.result !== 'success' || base.result !== 'success' || roof.result !== 'success') return;
  for (const properties of [
    {}, { render_height: null }, { render_height: 0, height: 25 },
    { render_height: 'bad', height: '42' }, { 'building:levels': '6' },
    { render_height: -12, 'building:levels': 3 },
    { render_height: 12, render_min_height: 15 },
    { render_height: 9999, render_min_height: 9999 },
    { render_min_height: 0, min_height: 8 },
  ]) {
    const feature = { type: 'Polygon' as const, properties };
    expect(height.value.evaluate({ zoom: 16 }, feature)).toBe(buildingHeight(properties));
    expect(base.value.evaluate({ zoom: 16 }, feature)).toBe(buildingBase(properties));
    expect(buildingHeight(properties)).toBeGreaterThan(buildingBase(properties));
    expect(roof.value.evaluate({ zoom: 16 }, feature)).toBeCloseTo(buildingHeight(properties) + 0.18);
  }
});

test('native facade palettes match deterministic ID variants across all themes and uses', () => {
  for (const theme of Object.keys(BUILDING_PALETTES) as (keyof typeof BUILDING_PALETTES)[]) {
    const color = createExpression(buildingColorExpression(theme), 'color');
    expect(color.result).toBe('success');
    if (color.result !== 'success') continue;
    for (const properties of [
      {}, { height: 18 }, { height: 60 }, { 'building:levels': '22' },
      { building: 'apartments' }, { building: 'Office' }, { class: 'WAREHOUSE' },
      { building: 'unknown', height: 30 }, { building: null, class: 'retail' },
    ]) {
      for (const id of [undefined, 1, 2, 3, 'way/abc120', 'way/abc121']) {
        expect(color.value.evaluate({ zoom: 16 }, { type: 'Polygon', id, properties }))
          .toEqual(Color.parse(buildingMaterialColor(theme, properties, id)));
      }
    }
  }
});

test('tier and variant expressions cover missing IDs, string IDs, short and elevated buildings', () => {
  const variant = createExpression(buildingVariantExpression(), 'variant');
  const tier = createExpression(buildingTierExpression(), 'tier');
  expect(variant.result).toBe('success'); expect(tier.result).toBe('success');
  if (variant.result !== 'success' || tier.result !== 'success') return;
  const cases = [{}, { height: 3 }, { height: 12 }, { height: 45 },
    { height: 60, min_height: 52 }, { height: 'bad', 'building:levels': '15' },
    { osm_id: 'ways/custom-alpha' }, { id: 123456, building: 'office' }];
  for (const properties of cases) for (const id of [undefined, 17, '1234567', 'way/custom-abc']) {
    const feature = { type: 'Polygon' as const, id, properties };
    expect(variant.value.evaluate({ zoom: 17 }, feature)).toBe(buildingVariant(properties, id));
    expect(tier.value.evaluate({ zoom: 17 }, feature)).toBe(buildingTier(properties));
  }
  expect([1, 2, 3].map(id => buildingVariant({}, id)).sort()).toEqual([0, 1, 2]);
  expect(buildingTier({ height: 60, min_height: 52 })).toBe('low');
});
