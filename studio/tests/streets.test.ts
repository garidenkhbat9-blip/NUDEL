import { describe, expect, it } from "vitest";
import { buildGraph, routeAlongStreets, simplify, tilesFor, type LngLat } from "../src/world/streets";

// A 3×3 grid of streets 0.002° apart (≈150 m), as road lines; the blocks between are buildings.
const S = 0.002; const X0 = 106.91; const Y0 = 47.91;
const lines: LngLat[][] = [];
for (let i = 0; i < 3; i++) {
  lines.push([0, 1, 2].map((j) => [X0 + j * S, Y0 + i * S] as LngLat)); // east–west
  lines.push([0, 1, 2].map((j) => [X0 + i * S, Y0 + j * S] as LngLat)); // north–south
}

describe("routing the robot along streets", () => {
  const graph = buildGraph(lines);

  it("goes round the block instead of through it", () => {
    // From the south-west corner to the centre of the north-east block's far corner.
    const path = routeAlongStreets(graph, [[X0, Y0], [X0 + 2 * S, Y0 + 2 * S]], false)!;
    expect(path[0]).toEqual([X0, Y0]);
    expect(path.at(-1)).toEqual([X0 + 2 * S, Y0 + 2 * S]);
    // Every corner of the path lies on a street (a grid line), never inside a block.
    for (const [x, y] of path) {
      const onStreet = Math.abs((x - X0) / S - Math.round((x - X0) / S)) < 1e-6 || Math.abs((y - Y0) / S - Math.round((y - Y0) / S)) < 1e-6;
      expect(onStreet).toBe(true);
    }
  });

  it("snaps points set off the road to the nearest street, and closes a loop", () => {
    const path = routeAlongStreets(graph, [[X0 + 0.0001, Y0 + 0.0001], [X0 + 2 * S, Y0], [X0 + 2 * S, Y0 + 2 * S]], true)!;
    expect(path.length).toBeGreaterThanOrEqual(3);
    expect(path[0]).toEqual([X0, Y0]);
  });

  it("joins roads cut at a tile edge (loose ends a few metres apart)", () => {
    const cut = buildGraph([[[X0, Y0], [X0 + S, Y0]], [[X0 + S + 0.00003, Y0], [X0 + 2 * S, Y0]]]);
    expect(routeAlongStreets(cut, [[X0, Y0], [X0 + 2 * S, Y0]], false)).not.toBeNull();
  });

  it("reports unconnected points", () => {
    const apart = buildGraph([[[X0, Y0], [X0 + S, Y0]], [[X0 + 5 * S, Y0], [X0 + 6 * S, Y0]]]);
    expect(routeAlongStreets(apart, [[X0, Y0], [X0 + 6 * S, Y0]], false)).toBeNull();
  });

  it("keeps only the corners of a straight street", () => {
    const straight: LngLat[] = [[X0, Y0], [X0 + S / 2, Y0], [X0 + S, Y0], [X0 + S, Y0 + S]];
    expect(simplify(straight)).toEqual([[X0, Y0], [X0 + S, Y0], [X0 + S, Y0 + S]]);
  });

  it("covers a box with tiles", () => {
    expect(tilesFor([106.9, 47.9, 106.92, 47.92], 14).length).toBeGreaterThan(0);
  });
});

import { buildingHeightAt, liftAboveBuildings, type BuildingShape } from "../src/world/streets";

describe("flying above buildings", () => {
  const tower: BuildingShape = { ring: [[106.912, 47.912], [106.913, 47.912], [106.913, 47.913], [106.912, 47.913], [106.912, 47.912]], height: 135, box: [106.912, 47.912, 106.913, 47.913] };

  it("knows the building height under a point", () => {
    expect(buildingHeightAt([106.9125, 47.9125], [tower])).toBe(135);
    expect(buildingHeightAt([106.90, 47.90], [tower])).toBe(0);
  });

  it("raises a leg that crosses a tower above it, and leaves open-ground legs alone", () => {
    const flight = [
      { at: [106.910, 47.9125] as LngLat, height: 60 },
      { at: [106.915, 47.9125] as LngLat, height: 60 }, // this leg crosses the tower
      { at: [106.915, 47.920] as LngLat, height: 60 },
    ];
    const h = liftAboveBuildings(flight, [tower], 25);
    expect(h[0]).toBe(160);
    expect(h[1]).toBe(160);
    expect(liftAboveBuildings([{ at: [106.90, 47.90], height: 60 }, { at: [106.905, 47.90], height: 70 }], [tower])).toEqual([60, 70]);
  });
});
