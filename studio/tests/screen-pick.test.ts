import { describe, expect, it } from "vitest";
import { pickNearest, projectPoint, MIN_PICK_RADIUS_PX } from "../src/world/objects/screen-pick";

// Identity: clip == world, so x,y in [-1,1] map across the screen.
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe("projectPoint", () => {
  it("maps clip space to CSS pixels with y down", () => {
    expect(projectPoint(identity, [0, 0, 0], 800, 600)).toEqual({ x: 400, y: 300, w: 1 });
    expect(projectPoint(identity, [1, 1, 0], 800, 600)).toMatchObject({ x: 800, y: 0 });
  });
  it("divides by w (perspective)", () => {
    const m = [...identity];
    m[15] = 2; // w = 2
    expect(projectPoint(m, [1, 0, 0], 800, 600)).toMatchObject({ x: 600, y: 300, w: 2 });
  });
  it("returns null behind the camera", () => {
    const m = [...identity];
    m[15] = -1;
    expect(projectPoint(m, [0, 0, 0], 800, 600)).toBeNull();
  });
});

describe("pickNearest", () => {
  const at = (x: number, y: number, w = 1) => ({ x, y, w });
  it("hits inside the radius and misses outside", () => {
    const c = [{ id: "a", center: at(100, 100), radiusPx: 40 }];
    expect(pickNearest(c, 130, 100)).toBe("a");
    expect(pickNearest(c, 150, 100)).toBeNull();
  });
  it("keeps a minimum touch radius for tiny objects", () => {
    const c = [{ id: "a", center: at(100, 100), radiusPx: 2 }];
    expect(pickNearest(c, 100 + MIN_PICK_RADIUS_PX - 1, 100)).toBe("a");
  });
  it("prefers the object nearer the camera when circles overlap", () => {
    const c = [
      { id: "far", center: at(100, 100, 5), radiusPx: 50 },
      { id: "near", center: at(120, 100, 2), radiusPx: 50 },
    ];
    expect(pickNearest(c, 105, 100)).toBe("near");
  });
});
