import { test, expect } from '@playwright/test';
import { createExpression, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { buildLanes, carBudget, joinLines, offsetRight, pointAt, type RoadLine } from '../src/traffic/road-network';
import { ROAD_SPECS, laneOffsets, metres, widthByClass } from '../src/traffic/road-spec';

test('lanes keep right-hand traffic: opposite directions on opposite sides', () => {
  // A primary road running east along z = 0.
  const road: RoadLine = { points: [[0, 0], [200, 0]], cls: 'primary', oneway: 0 };
  const lanes = buildLanes([road]);
  expect(lanes).toHaveLength(4); // 2 lanes each way
  const eastbound = lanes.filter(l => l.points[0][0] < l.points[1][0]);
  const westbound = lanes.filter(l => l.points[0][0] > l.points[1][0]);
  expect(eastbound).toHaveLength(2);
  // Travelling east, the right side is south (+z); travelling west it is north (-z).
  for (const l of eastbound) expect(l.points[0][1]).toBeGreaterThan(0);
  for (const l of westbound) expect(l.points[0][1]).toBeLessThan(0);
  // Lane centres sit inside the painted carriageway (16 m: centres at ±2 and ±6 m).
  expect(eastbound.map(l => l.points[0][1]).sort()).toEqual([2, 6]);
});

test('one-way streets carry all lanes in their direction; -1 reverses it', () => {
  const lanes = buildLanes([{ points: [[0, 0], [0, -100]], cls: 'secondary', oneway: -1 }]);
  expect(lanes).toHaveLength(4);
  for (const l of lanes) expect(l.points[0][1]).toBeLessThan(l.points[1][1]); // reversed: now heading south
});

test('tile-clipped pieces join into one road, keeping one-way direction', () => {
  const joined = joinLines([
    { points: [[0, 0], [50, 0]], cls: 'primary', oneway: 1 },
    { points: [[50, 0.2], [120, 0]], cls: 'primary', oneway: 1 },
    { points: [[300, 0], [400, 0]], cls: 'primary', oneway: 1 },
  ]);
  expect(joined).toHaveLength(2);
  expect(joined.find(l => l.points.length === 3)!.points[0]).toEqual([0, 0]);
});

test('offset lanes stay parallel through a bend and positions interpolate', () => {
  const lane = offsetRight([[0, 0], [100, 0], [100, 100]], 3);
  expect(lane[0]).toEqual([0, 3]);
  expect(lane[2][0]).toBeCloseTo(97);
  const built = buildLanes([{ points: [[0, 0], [100, 0]], cls: 'minor', oneway: 1 }], 10);
  const p = pointAt(built[0], 25);
  expect(p.x).toBeCloseTo(25);
  expect(p.dx).toBeCloseTo(1);
});

test('car budget follows visible street length and never passes the cap', () => {
  const lanes = buildLanes([{ points: [[0, 0], [1000, 0]], cls: 'primary', oneway: 0 }]);
  expect(carBudget(lanes, 40)).toBe(40);
  expect(carBudget(lanes, 40, 200)).toBe(20);
  expect(carBudget([], 40)).toBe(0);
});

test('lane offsets match the painted dividers', () => {
  for (const spec of Object.values(ROAD_SPECS)) {
    const offs = laneOffsets(spec, false);
    const laneW = spec.width / 2 / spec.lanesPerDirection;
    expect(offs[offs.length - 1] + laneW / 2).toBeCloseTo(spec.width / 2);
  }
});

test('kinetic road widths are true to scale and valid style expressions', () => {
  const expr = metres(widthByClass);
  const compiled = createExpression(expr, 'layers.x.paint.line-width' as never, { type: 'number', 'property-type': 'data-driven', expression: { interpolated: true, parameters: ['zoom', 'feature'] } } as never);
  expect(compiled.result).toBe('success');
  if (compiled.result !== 'success') return;
  const px = compiled.value.evaluate({ zoom: 17 }, { type: 'LineString', properties: { class: 'primary' } } as never) as number;
  // 16 m at zoom 17 near 47.9° N: about 0.4 m per pixel → ~40 px.
  expect(px).toBeGreaterThan(36);
  expect(px).toBeLessThan(44);
  expect(validateStyleMin({ version: 8, sources: { openmaptiles: { type: 'vector', url: 'x' } }, layers: [
    { id: 'w', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-width': expr } },
  ] } as never).map(e => e.message)).toEqual([]);
});
