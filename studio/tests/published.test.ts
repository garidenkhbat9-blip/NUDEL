import { describe, expect, it } from "vitest";
import { assetFileName, createPublishedWorld, masksOf, readPublishedWorld } from "../src/world/published";
import type { AssetMeta, PlacedObject } from "../src/world/objects/model";
import type { HiddenBuilding } from "../src/world/objects/editor-state";

const obj = (over: Partial<PlacedObject>): PlacedObject => ({
  id: "o1", assetId: "a1", name: "Цамхаг", lng: 106.9176, lat: 47.9189, altitude: 0,
  heading: 0, pitch: 0, roll: 0, scale: 1, visible: true, ...over,
});
const asset: AssetMeta = {
  id: "a1", name: "Цамхаг", fileName: "tower.glb", bytes: 2048, category: "buildings",
  triangles: 10, size: [10, 20, 10], animations: 0, createdAt: "2026-12-22T00:00:00Z",
};
const square = [[[106.9, 47.9], [106.901, 47.9], [106.901, 47.901], [106.9, 47.901], [106.9, 47.9]]] as [number, number][][];
const hiddenBuilding: HiddenBuilding = { id: 7, footprint: square, parts: [square], lng: 106.9, lat: 47.9, height: 40 };

describe("published world", () => {
  it("publishes visible objects, their model files, modules and hidden buildings", () => {
    const { world, missing } = createPublishedWorld(
      [obj({}), obj({ id: "o2", visible: false }), obj({ id: "ufo", assetId: "module:alien-ufo", schedule: { on: true, from: "20:00", every: 6 } })],
      [hiddenBuilding, { id: 9, lng: 0, lat: 0, height: 5 }],
      [asset],
      new Date("2026-12-22T03:00:00Z"),
    );
    expect(missing).toEqual([]);
    expect(world.objects.map((o) => o.id)).toEqual(["o1", "ufo"]);
    expect(world.objects[1].schedule).toEqual({ on: true, from: "20:00", every: 6 });
    expect(world.assets).toEqual({ a1: { file: "assets/a1.glb", name: "Цамхаг", bytes: 2048 } });
    expect(world.hidden).toEqual([{ id: 7, footprint: square, parts: [square] }]);
    expect(masksOf(world)).toEqual([{ id: 7, polygon: square }]);
  });

  it("leaves out objects whose model is not in the library", () => {
    const { world, missing } = createPublishedWorld([obj({ assetId: "gone" })], [], [asset]);
    expect(missing).toEqual(["gone"]);
    expect(world.objects).toEqual([]);
  });

  it("reads back what it wrote and refuses anything else", () => {
    const { world } = createPublishedWorld([obj({})], [hiddenBuilding], [asset]);
    expect(readPublishedWorld(JSON.parse(JSON.stringify(world)))).toEqual(world);
    expect(readPublishedWorld(null)).toBeNull();
    expect(readPublishedWorld("<!doctype html>")).toBeNull();
    expect(readPublishedWorld({ format: 2, objects: [] })).toBeNull();
    // A file path outside assets/ is never fetched.
    const bad = readPublishedWorld({ ...world, assets: { a1: { file: "../../secret.glb", name: "x", bytes: 1 } } });
    expect(bad?.objects).toEqual([]);
  });

  it("names model files safely", () => {
    expect(assetFileName({ id: "a/../b", fileName: "x.GLTF" })).toBe("assets/ab.gltf");
  });
});
