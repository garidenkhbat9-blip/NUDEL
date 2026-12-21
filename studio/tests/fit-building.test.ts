import { describe, expect, it } from "vitest";
import { fitToBuilding, footprintRect } from "../src/world/objects/fit-building";
import type { Polygon } from "../src/world/building-pick";

const LAT = 47.918;
const kx = 111_320 * Math.cos((LAT * Math.PI) / 180);
/** A w × d metre rectangle centred on (106.914, LAT), long side turned `deg` anticlockwise from east. */
function rect(w: number, d: number, deg: number): Polygon {
  const a = (deg * Math.PI) / 180;
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) =>
    [106.914 + (x * Math.cos(a) - y * Math.sin(a)) / kx, LAT + (x * Math.sin(a) + y * Math.cos(a)) / 111_320] as [number, number]);
  return [[...corners, corners[0]]];
}

describe("fitting a model to a hidden building", () => {
  it("measures a turned footprint", () => {
    const r = footprintRect(rect(40, 12, 30))!;
    expect(r.long).toBeCloseTo(40, 1);
    expect(r.short).toBeCloseTo(12, 1);
    expect(r.heading).toBeCloseTo(150, 0); // 30° anticlockwise = 330° clockwise ≡ 150° for a rectangle
    expect(r.lng).toBeCloseTo(106.914, 6);
    expect(r.lat).toBeCloseTo(LAT, 6);
  });

  it("stretches a model to the footprint and height", () => {
    const fit = fitToBuilding([10, 5, 4], { footprint: rect(40, 12, 0), height: 30 }, "exact")!;
    expect(fit.heading).toBeCloseTo(0, 3);
    expect(fit.scale).toBeCloseTo(6, 5); // 30 m tall / 5 m model
    expect(fit.stretch![0] * 10 * fit.scale).toBeCloseTo(40, 1);
    expect(fit.stretch![1] * 5 * fit.scale).toBeCloseTo(30, 5);
    expect(fit.stretch![2] * 4 * fit.scale).toBeCloseTo(12, 1);
    expect(fit.altitude).toBe(0);
  });

  it("turns a model whose long side is its length onto the building's long side", () => {
    const fit = fitToBuilding([4, 5, 10], { footprint: rect(40, 12, 0), height: 30 }, "exact")!;
    expect(fit.heading).toBeCloseTo(90, 3);
    expect(fit.stretch![0] * 4 * fit.scale).toBeCloseTo(12, 1);
    expect(fit.stretch![2] * 10 * fit.scale).toBeCloseTo(40, 1);
  });

  it("keeps proportions when asked: as big as fits on the footprint", () => {
    const fit = fitToBuilding([10, 5, 4], { footprint: rect(40, 12, 0), height: 30 }, "proportional")!;
    expect(fit.stretch).toEqual([1, 1, 1]);
    expect(fit.scale).toBeCloseTo(3, 1); // 12 / 4 limits it
  });

  it("refuses a model without size", () => {
    expect(fitToBuilding([0, 5, 4], { footprint: rect(40, 12, 0), height: 30 }, "exact")).toBeNull();
  });
});
