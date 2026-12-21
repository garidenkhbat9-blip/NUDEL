import { describe, expect, it } from "vitest";
import { EditorState, hiddenKey } from "../src/world/objects/editor-state";
import type { AssetMeta } from "../src/world/objects/model";

const asset: AssetMeta = {
  id: "a1", name: "Ship", fileName: "ship.glb", bytes: 10, category: "vehicles",
  triangles: 12, size: [10, 4, 10], animations: 0, createdAt: "2026-12-21T00:00:00Z",
};
const at = { lng: 106.9176, lat: 47.9189 };
let n = 0;
const ids = () => `id${++n}`;

describe("editor state", () => {
  it("adds, selects and names objects uniquely", () => {
    const s = new EditorState([], ids);
    const a = s.add(asset, at);
    const b = s.add(asset, at);
    expect(s.objects).toHaveLength(2);
    expect(s.selectedId).toBe(b.id);
    expect([a.name, b.name]).toEqual(["Ship", "Ship 2"]);
  });

  it("undoes and redoes every kind of change", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at);
    s.update(o.id, { altitude: 150 });
    expect(s.selected?.altitude).toBe(150);
    s.undo();
    expect(s.selected?.altitude).toBe(0);
    s.redo();
    expect(s.selected?.altitude).toBe(150);
    s.remove(o.id);
    expect(s.objects).toHaveLength(0);
    expect(s.undo()).toBe(true);
    expect(s.objects).toHaveLength(1);
  });

  it("makes one undo step from a whole drag", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at);
    s.preview(o.id, { lng: 106.92 });
    s.preview(o.id, { lng: 106.93 });
    s.commitPreview();
    expect(s.selected?.lng).toBe(106.93);
    s.undo();
    expect(s.selected?.lng).toBe(at.lng);
    expect(s.canUndo).toBe(true); // the add is still there
  });

  it("drops a pending preview when nothing changed", () => {
    const s = new EditorState([], ids);
    s.add(asset, at);
    const steps = s.historyLength;
    s.commitPreview();
    expect(s.historyLength).toBe(steps);
  });

  it("clears redo after a new change", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at);
    s.update(o.id, { scale: 2 });
    s.undo();
    s.update(o.id, { scale: 3 });
    expect(s.canRedo).toBe(false);
  });

  it("duplicates 5 m east with a new name", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at);
    const copy = s.duplicate(o.id)!;
    const metres = (copy.lng - o.lng) * 111_320 * Math.cos((o.lat * Math.PI) / 180);
    expect(metres).toBeCloseTo(5, 1);
    expect(copy.name).toBe("Ship 2");
    expect(s.selectedId).toBe(copy.id);
  });

  it("removes all placements of a deleted asset, and undo never brings them back", () => {
    const s = new EditorState([], ids);
    s.add(asset, at); s.add(asset, at);
    const robot = s.add({ ...asset, id: "a2", name: "Robot" }, at);
    s.update(robot.id, { altitude: 20 });
    expect(s.removeAsset("a1")).toBe(2);
    expect(s.objects.map((o) => o.name)).toEqual(["Robot"]);
    while (s.undo()) { /* walk all history */ }
    expect(s.objects.every((o) => o.assetId === "a2")).toBe(true);
  });

  it("ignores updates to unknown objects and normalises values", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at);
    const steps = s.historyLength;
    s.update("nope", { altitude: 3 });
    expect(s.historyLength).toBe(steps);
    s.update(o.id, { heading: 370 });
    expect(s.selected?.heading).toBe(10);
  });

  it("has the new selection in place when listeners hear about an add", () => {
    const s = new EditorState([], ids);
    let selectedDuringNotify: string | null = "unset";
    s.onChange(() => { selectedDuringNotify = s.selectedId; });
    const o = s.add(asset, at);
    expect(selectedDuringNotify).toBe(o.id);
  });

  it("tells listeners what changed", () => {
    const s = new EditorState([], ids);
    const seen: string[] = [];
    s.onChange((r) => seen.push(r));
    const o = s.add(asset, at);
    s.select(null);
    s.preview(o.id, { altitude: 5 });
    expect(seen).toEqual(["objects", "selection", "preview"]);
  });

  it("deselects an object that undo removes", () => {
    const s = new EditorState([], ids);
    s.add(asset, at);
    s.undo();
    expect(s.selectedId).toBeNull();
  });
});

describe("locked objects", () => {
  it("locks and unlocks in one undo step each; a copy starts unlocked", () => {
    const s = new EditorState([], ids);
    const o = s.add(asset, at)!;
    s.update(o.id, { locked: true });
    expect(s.find(o.id)!.locked).toBe(true);
    const copy = s.duplicate(o.id)!;
    expect(copy.locked).toBe(false);
    s.undo(); s.undo();
    expect(s.find(o.id)!.locked).toBeFalsy();
  });
});

describe("hidden map buildings", () => {
  const blueSky = { id: 2420331442, lng: 106.917, lat: 47.919, height: 105 };
  it("hides once, shows again, and undoes", () => {
    const s = new EditorState([], ids);
    s.hideBuilding(blueSky);
    s.hideBuilding(blueSky);
    expect(s.hiddenBuildings).toHaveLength(1);
    s.undo();
    expect(s.hiddenBuildings).toHaveLength(0);
    s.redo();
    s.showBuilding(hiddenKey(blueSky));
    expect(s.hiddenBuildings).toHaveLength(0);
  });
  it("loads a saved draft with buildings and objects", () => {
    const s = new EditorState({ objects: [], hiddenBuildings: [blueSky] }, ids);
    expect(s.hiddenBuildings[0].id).toBe(blueSky.id);
  });
  it("keeps two buildings of one merged map feature apart", () => {
    const s = new EditorState([], ids);
    const box = (x: number): [number, number][][] => [[[x, 47.9], [x + 0.0001, 47.9], [x + 0.0001, 47.9001], [x, 47.9], [x, 47.9]]];
    const a = { id: 33107980, lng: 106.9, lat: 47.9, height: 5, footprint: box(106.9) };
    const b = { id: 33107980, lng: 106.91, lat: 47.9, height: 5, footprint: box(106.91) };
    s.hideBuilding(a);
    s.hideBuilding(b);
    expect(s.hiddenBuildings).toHaveLength(2);
    s.showBuilding(hiddenKey(a));
    expect(s.hiddenBuildings.map((x) => x.lng)).toEqual([106.91]);
  });
});
