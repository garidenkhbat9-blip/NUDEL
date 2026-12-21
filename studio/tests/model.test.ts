import { describe, expect, it } from "vitest";
import { checkModelFile, displayName, normalizeObject, uniqueName, weightWarnings, LIMITS, type PlacedObject } from "../src/world/objects/model";

const base: PlacedObject = {
  id: "o1", assetId: "a1", name: "Ship", lng: 106.9, lat: 47.9, altitude: 0,
  heading: 0, pitch: 0, roll: 0, scale: 1, visible: true,
};

describe("model files", () => {
  it("accepts .glb and .gltf regardless of case", () => {
    expect(checkModelFile("Ship.GLB", 1000)).toEqual({ ok: true });
    expect(checkModelFile("robot.gltf", 1000)).toEqual({ ok: true });
  });
  it("rejects other formats with a next step", () => {
    const r = checkModelFile("ship.fbx", 1000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("GLB");
  });
  it("rejects empty and oversized files", () => {
    expect(checkModelFile("a.glb", 0).ok).toBe(false);
    expect(checkModelFile("a.glb", LIMITS.maxBytes + 1).ok).toBe(false);
    expect(checkModelFile("a.glb", LIMITS.maxBytes).ok).toBe(true);
  });
  it("warns when a model is heavy for phones", () => {
    expect(weightWarnings({ bytes: 1_000, triangles: 1_000 })).toEqual([]);
    expect(weightWarnings({ bytes: LIMITS.heavyBytes + 1, triangles: 10 })).toHaveLength(1);
    expect(weightWarnings({ bytes: 10, triangles: LIMITS.heavyTriangles + 1 })).toHaveLength(1);
  });
  it("turns a file name into a display name", () => {
    expect(displayName("alien_ship-v2.glb")).toBe("alien ship v2");
    expect(displayName(".glb")).toBe("Загвар");
  });
});

describe("placed objects", () => {
  it("wraps angles and clamps ranges", () => {
    const o = normalizeObject({ ...base, heading: -30, pitch: 200, roll: -190, scale: 0, altitude: 99999, lat: 89 });
    expect(o.heading).toBe(330);
    expect(o.pitch).toBe(-160);
    expect(o.roll).toBe(170);
    expect(o.scale).toBe(0.01);
    expect(o.altitude).toBe(5000);
    expect(o.lat).toBe(85);
  });
  it("replaces non-numbers with the previous safe values", () => {
    const o = normalizeObject({ ...base, altitude: Number.NaN, scale: Number.POSITIVE_INFINITY });
    expect(o.altitude).toBe(0);
    expect(o.scale).toBe(1);
  });
  it("trims names and falls back when empty", () => {
    expect(normalizeObject({ ...base, name: "  Портал  " }).name).toBe("Портал");
    expect(normalizeObject({ ...base, name: "   " }).name).toBe("Объект");
  });
  it("numbers repeated names", () => {
    expect(uniqueName("Ship", [])).toBe("Ship");
    expect(uniqueName("Ship", ["Ship", "Ship 2"])).toBe("Ship 3");
  });
});

import { placedSize, resizeTo } from "../src/world/objects/model";
describe("sizing", () => {
  const o = { scale: 1, stretch: [1, 1, 1] as [number, number, number] };
  it("locked: sets a dimension by scaling everything", () => {
    const r = resizeTo([22, 36, 16], o, 1, 105, true);
    expect(r.scale).toBeCloseTo(105 / 36);
    expect(placedSize([22, 36, 16], r)[1]).toBeCloseTo(105);
    expect(placedSize([22, 36, 16], r)[0]).toBeCloseTo(22 * 105 / 36);
  });
  it("unlocked: stretches only that axis", () => {
    const r = resizeTo([10, 10, 10], { scale: 2, stretch: [1, 1, 1] }, 0, 40, false);
    expect(r.scale).toBe(2);
    expect(r.stretch).toEqual([2, 1, 1]);
    expect(placedSize([10, 10, 10], r)).toEqual([40, 20, 20]);
  });
  it("ignores zero, negative and unknown sizes", () => {
    expect(resizeTo([0, 0, 0], o, 1, 50, true)).toEqual(o);
    expect(resizeTo([10, 10, 10], o, 1, -5, true)).toEqual(o);
  });
  it("defaults stretch for old drafts", () => {
    expect(normalizeObject({ ...base }).stretch).toEqual([1, 1, 1]);
  });
});

import { insertionIndex, localToLngLat, lngLatToLocal } from "../src/world/objects/model";
describe("route coordinates", () => {
  const o = { lng: 106.9176, lat: 47.9189, heading: 30, scale: 2, stretch: [1.5, 1, 0.5] as [number, number, number] };
  it("round-trips local metres through longitude/latitude", () => {
    const at = localToLngLat(o, 12, -7);
    const [x, z] = lngLatToLocal(o, at.lng, at.lat);
    expect(x).toBeCloseTo(12, 3);
    expect(z).toBeCloseTo(-7, 3);
  });
  it("heading 90 turns local east into south", () => {
    const flat = { ...o, heading: 90, scale: 1, stretch: [1, 1, 1] as [number, number, number] };
    const at = localToLngLat(flat, 10, 0);
    expect(at.lat).toBeLessThan(flat.lat);
    expect(Math.abs(at.lng - flat.lng)).toBeLessThan(1e-9);
  });
  it("inserts a point into the nearest segment of a loop", () => {
    const square: [number, number, number][] = [[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]];
    expect(insertionIndex(square, 5, -1, true)).toBe(1);
    expect(insertionIndex(square, -1, 5, true)).toBe(4);
  });
  it("never inserts after the hover point of a flight", () => {
    const flight: [number, number, number][] = [[-50, 70, -50], [0, 20, 0]];
    expect(insertionIndex(flight, 30, 0, false, true)).toBe(1);
  });
});
