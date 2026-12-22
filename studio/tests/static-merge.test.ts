import { describe, expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { mergeStaticMeshes } from "../src/world/modules/static-merge";

describe("mergeStaticMeshes", () => {
  it("merges still meshes per material and leaves moving, blinking and mirrored ones alone", () => {
    const root = new Group();
    const stone = new MeshBasicMaterial(); const glass = new MeshBasicMaterial();
    for (let i = 0; i < 10; i++) { const m = new Mesh(new BoxGeometry(1, 1, 1), i % 2 ? stone : glass); m.position.set(i * 2, 0, 0); root.add(m); }
    const fan = new Mesh(new BoxGeometry(1, 1, 1), stone); root.add(fan);
    const lamp = new Mesh(new BoxGeometry(1, 1, 1), stone); root.add(lamp);
    const mirrored = new Mesh(new BoxGeometry(1, 1, 1), stone); mirrored.scale.x = -1; root.add(mirrored);
    let t = 0;
    const result = mergeStaticMeshes(root, (dt) => { t += dt; fan.rotation.y = t; lamp.visible = Math.floor(t) % 2 === 0; });
    expect(result.before).toBe(12); // the mirrored one is never a candidate
    // 2 merged (stone, glass) + fan + lamp + mirrored
    expect(result.after).toBe(5);
    expect(fan.parent).toBe(root);
    expect(lamp.parent).toBe(root);
    const merged = root.children.filter((c) => c.name.startsWith("merged:")) as Mesh[];
    expect(merged.length).toBe(2);
    // Same place as before: glass boxes at x = 0, 4 … 16 and stone at 2, 6 … 18 (each ±0.5).
    const spans = merged.map((m) => [m.geometry.boundingBox!.min.x, m.geometry.boundingBox!.max.x]).sort((a, b) => a[0] - b[0]);
    expect(spans).toEqual([[-0.5, 16.5], [1.5, 18.5]]);
  });

  it("leaves small models untouched", () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    expect(mergeStaticMeshes(root, () => {})).toEqual({ before: 1, after: 1 });
  });
});
