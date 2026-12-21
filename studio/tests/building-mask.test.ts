import { describe, expect, it } from "vitest";
import { footprintKey, toFeatureCollection } from "../src/world/building-mask";
import type { Polygon } from "../src/world/building-pick";

const box = (x: number, y: number, w = 0.0001, h = 0.0001): Polygon => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
const a = box(106.9, 47.9); const b = box(106.91, 47.91);

describe("hidden building helpers", () => {
  it("sends plain copies to the map (MapLibre cannot re-send prototype-less objects)", () => {
    const props = Object.assign(Object.create(null), { render_height: 5 });
    const [f] = toFeatureCollection([{ id: 1, properties: props, polygon: a }]).features;
    expect(Object.getPrototypeOf(f.properties)).toBe(Object.prototype);
    expect(f.geometry.coordinates).toEqual(a);
    expect(f.geometry.coordinates).not.toBe(a);
  });

  it("tells buildings of one merged map feature apart by key", () => {
    expect(footprintKey(1, a)).not.toBe(footprintKey(1, b));
    expect(footprintKey(1)).toBe("1");
  });
});
