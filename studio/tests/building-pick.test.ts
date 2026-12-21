import { describe, expect, it } from "vitest";
import { entryAltitude, frontmost, inPolygons, type Polygon } from "../src/world/building-pick";

const square = (x: number, y: number, size: number): Polygon => [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]];

// A ray seen from the south-west, tilted: at altitude h it is h/100 east and north of its ground point (5, 5).
const rayAt = (h: number): [number, number] => [5 + h / 100, 5 + h / 100];

describe("picking the building in front", () => {
  it("knows inside from outside and respects holes", () => {
    const courtyard: Polygon = [square(0, 0, 10)[0], square(4, 4, 2)[0]];
    expect(inPolygons([1, 1], [courtyard])).toBe(true);
    expect(inPolygons([5, 5], [courtyard])).toBe(false);
    expect(inPolygons([11, 1], [courtyard])).toBe(false);
  });

  it("finds where the view ray enters a building", () => {
    const tower = { base: 0, height: 300, polygons: [square(6, 6, 4)] };
    // The ray is above the tower's footprint between altitudes 100 and 500: it enters at its roof, 300 m.
    expect(entryAltitude(rayAt, tower)).toBeCloseTo(300, 0);
    expect(entryAltitude(rayAt, { base: 0, height: 50, polygons: [square(6, 6, 4)] })).toBe(-1);
  });

  it("chooses the tall tower in front, not the low building listed first behind it", () => {
    const low = { value: "low behind", base: 0, height: 5, polygons: [square(4.5, 4.5, 1)] };
    const tower = { value: "tower", base: 0, height: 300, polygons: [square(6, 6, 4)] };
    expect(frontmost([low, tower], rayAt)).toBe("tower");
  });

  it("falls back to the first hit when the geometry does not say", () => {
    expect(frontmost([{ value: "a", base: 0, height: 10, polygons: [] }], rayAt)).toBe("a");
    expect(frontmost([], rayAt)).toBeNull();
  });
});
