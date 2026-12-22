import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { maxDeviation, roundedLoop, type XZ } from "../src/world/modules/walk-path";

// A street loop: long straights, sharp corners, uneven segment lengths.
const STREETS: XZ[] = [[0, 0], [420, 0], [425, 8], [425, 300], [0, 300], [0, 290]];

const splineSamples = (pts: XZ[], type: "catmullrom" | "centripetal"): XZ[] => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, type, 0.5);
  return c.getSpacedPoints(4000).map((v) => [v.x, v.z] as XZ);
};

describe("roundedLoop", () => {
  it("keeps the walker on the drawn street line (the old spline swung far off it)", () => {
    expect(maxDeviation(splineSamples(STREETS, "catmullrom"), STREETS)).toBeGreaterThan(8);
    const walk = splineSamples(roundedLoop(STREETS), "centripetal");
    // Only the corner rounding (radius 6 m) leaves the line, by under 2.5 m.
    expect(maxDeviation(walk, STREETS)).toBeLessThan(2.5);
  });

  it("samples evenly and drops duplicate points", () => {
    const pts = roundedLoop([[0, 0], [0, 0], [50, 0], [50, 50], [0, 50], [0, 0]], 6, 1);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      expect(d).toBeGreaterThan(0.2);
      expect(d).toBeLessThanOrEqual(1.01);
    }
  });

  it("leaves a short loop usable", () => {
    expect(roundedLoop([[0, 0], [4, 0], [2, 3]]).length).toBeGreaterThan(5);
  });
});
