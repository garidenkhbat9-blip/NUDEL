import { describe, expect, it } from "vitest";
import { footprintKey, maskedIds, piecesOf, restOf, sameBuilding, toFeatureCollection } from "../src/world/building-mask";
import type { Polygon } from "../src/world/building-pick";

const box = (x: number, y: number, w = 0.0001, h = 0.0001): Polygon => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
// One merged map feature: three 5 m buildings far apart (as OpenFreeMap delivers them), one id.
const a = box(106.9, 47.9); const b = box(106.91, 47.91); const c = box(106.92, 47.9);
const merged = { id: 33107980, properties: { render_height: 5 }, geometry: { type: "MultiPolygon", coordinates: [a, b, c] } };
const tower = { id: 2420331442, properties: { render_height: 105 }, geometry: { type: "Polygon", coordinates: box(106.95, 47.95) } };

describe("hiding one building of a merged group", () => {
  it("splits merged features into footprints", () => {
    expect(piecesOf([merged, tower])).toHaveLength(4);
  });

  it("redraws every other building of the group, not the hidden one", () => {
    const rest = restOf([merged, tower], [{ id: 33107980, footprint: b }]);
    expect(rest.map((p) => p.polygon)).toEqual([a, c]);
    expect(maskedIds([{ id: 33107980, footprint: b }])).toEqual([33107980]);
  });

  it("draws a footprint carried by two tiles once", () => {
    const rest = restOf([merged, merged], [{ id: 33107980, footprint: b }]);
    expect(rest).toHaveLength(2);
  });

  it("recognises the same building in another tile but not its row-house neighbour", () => {
    expect(sameBuilding(b, b)).toBe(true);
    // Shares one wall (two corners) with b: a different building.
    const neighbour = box(106.9101, 47.91);
    expect(sameBuilding(neighbour, b)).toBe(false);
  });

  it("keeps an older entry without a footprint hiding its whole feature", () => {
    expect(restOf([merged], [{ id: 33107980 }])).toHaveLength(0);
  });

  it("sends plain copies to the map (MapLibre cannot re-send prototype-less objects)", () => {
    const props = Object.assign(Object.create(null), { render_height: 5 });
    const [f] = toFeatureCollection([{ id: 1, properties: props, polygon: a }]).features;
    expect(Object.getPrototypeOf(f.properties)).toBe(Object.prototype);
    expect(f.geometry.coordinates).toEqual(a);
    expect(f.geometry.coordinates).not.toBe(a);
  });

  it("tells buildings of one group apart by key", () => {
    expect(footprintKey(1, a)).not.toBe(footprintKey(1, b));
    expect(footprintKey(1)).toBe("1");
  });
});
