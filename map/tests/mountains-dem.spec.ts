import { test, expect } from '@playwright/test';
import { aboveValley, blur, decodeTerrarium, encodeTerrarium, pixelLngLat, regionWeight, relativeHeights, VALLEY_FLOOR_M } from '../src/terrain/dem';

test('the city valley stays flat and mountains rise by their height above it', () => {
  expect(aboveValley(1297)).toBe(0);            // Sükhbaatar Square
  expect(aboveValley(VALLEY_FLOOR_M)).toBe(0);
  expect(aboveValley(VALLEY_FLOOR_M + 10)).toBeCloseTo(100 / 60);  // soft foot, no crease
  expect(aboveValley(2202)).toBeCloseTo(2202 - VALLEY_FLOOR_M - 15); // Bogd Khan's peak
  // Continuous and rising through the knee.
  for (let h = VALLEY_FLOOR_M; h < VALLEY_FLOOR_M + 60; h += 1) expect(aboveValley(h + 1)).toBeGreaterThan(aboveValley(h) - 1e-9);
});

test('terrarium heights survive encoding to the precision MapLibre reads', () => {
  const heights = Float32Array.from([0, 1, 37.5, 857.25, 1200]);
  const rgba = encodeTerrarium(heights, new Uint8ClampedArray(heights.length * 4));
  const back = decodeTerrarium(rgba);
  heights.forEach((h, i) => expect(back[i]).toBeCloseTo(h, 1));
});

test('heights fade to nothing at the edge of the region and are held flat on built-up land', () => {
  expect(regionWeight(106.92, 47.92)).toBe(1);
  expect(regionWeight(106.46, 47.92)).toBeLessThan(0.1);
  expect(regionWeight(100, 47.92)).toBe(0);
  // A zoom-11 tile over Bogd Khan: half of it built up.
  const z = 11, x = Math.floor((107.0 + 180) / 360 * 2 ** z), y = Math.floor((1 - Math.asinh(Math.tan(47.81 * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
  const elevations = new Float32Array(256 * 256).fill(2000);
  const built = new Float32Array(256 * 256).map((_, i) => (i % 256 < 128 ? 1 : 0));
  const out = relativeHeights(z, x, y, elevations, built);
  expect(out[100 * 256 + 10]).toBe(0);
  expect(out[100 * 256 + 200]).toBeCloseTo(2000 - VALLEY_FLOOR_M - 15, 0);
  const [lng, lat] = pixelLngLat(z, x, y, 128, 128);
  expect(Math.abs(lng - 107.0)).toBeLessThan(0.2);
  expect(Math.abs(lat - 47.81)).toBeLessThan(0.2);
});

test('the built-up mask blurs smoothly and keeps its total', () => {
  const size = 32;
  const field = new Float32Array(size * size).map((_, i) => (i % size < 16 ? 1 : 0));
  const total = field.reduce((a, b) => a + b, 0);
  blur(field, size, 3);
  const row = Array.from(field.slice(10 * size, 11 * size));
  for (let i = 1; i < size; i++) expect(row[i]).toBeLessThanOrEqual(row[i - 1] + 1e-6);
  expect(field.reduce((a, b) => a + b, 0)).toBeCloseTo(total, -1);
});
