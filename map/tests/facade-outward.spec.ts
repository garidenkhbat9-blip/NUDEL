import { test, expect } from '@playwright/test';
import { facadeGeometry } from '../src/buildings/building-facades';

// Each triangle's winding normal: (b - a) × (c - a), as three.js decides the front face.
function normals(positions: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }) {
  const out: { n: number[]; c: number[] }[] = [];
  for (let i = 0; i < positions.count; i += 3) {
    const p = [0, 1, 2].map(k => [positions.getX(i + k), positions.getY(i + k), positions.getZ(i + k)]);
    const u = p[1].map((v, k) => v - p[0][k]), w = p[2].map((v, k) => v - p[0][k]);
    out.push({ n: [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], c: [0, 1, 2].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3) });
  }
  return out;
}

test('window panes face out of the building (drawn from outside only) for either winding, into courtyards for holes', () => {
  const outer = [[0, 0, 0], [20, 0, 0], [20, 0, 20], [0, 0, 20]];
  const hole = [[5, 0, 5], [15, 0, 5], [15, 0, 15], [5, 0, 15]];
  for (const reversed of [false, true]) {
    const g = facadeGeometry([outer, hole].map(ring => reversed ? [...ring].reverse() : ring), 0, 30, 1);
    const tris = normals(g.getAttribute('position') as never);
    expect(tris.length).toBe(16);
    tris.forEach(({ n, c }, i) => {
      const fromCentre = [c[0] - 10, c[2] - 10];
      const facing = n[0] * fromCentre[0] + n[2] * fromCentre[1];
      // Outer walls (first 4 walls = 8 triangles) face away from the centre; courtyard walls face it.
      if (i < 8) expect(facing).toBeGreaterThan(0); else expect(facing).toBeLessThan(0);
    });
    g.dispose();
  }
});

test('edges along a map tile cut get no windows', () => {
  const ring = [[0, 0, 0], [20, 0, 0], [20, 0, 20], [0, 0, 20]];
  const g = facadeGeometry([ring], 0, 30, 1, (_ring, edge) => edge === 1);
  expect(g.getAttribute('position').count).toBe(3 * 6);
  g.dispose();
});
