import { BufferGeometry, Matrix4, Mesh, type Material, type Object3D } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Fewer draw calls for a built-in module: its still parts (walls, columns, window frames…)
 * are merged into one mesh per material. A landmark is made of hundreds of small meshes, and
 * each one costs a draw call every frame (1600 for seven landmarks), which made the map stutter.
 *
 * Which parts are still is found by running the module for a while (`run` advances it) and
 * watching every mesh: one that moved, turned, showed, hid or changed shape is left alone, as is
 * everything under it. The look does not change; only the number of meshes does.
 */
export interface MergeResult { before: number; after: number }

interface Watch { mesh: Mesh; local: Matrix4; visible: boolean; versions: number[] }

const relativeMatrix = (o: Object3D, root: Object3D, out: Matrix4) => {
  out.identity();
  for (let n: Object3D | null = o; n && n !== root; n = n.parent) out.premultiply(n.matrix);
  return out;
};
const chainVisible = (o: Object3D, root: Object3D) => {
  for (let n: Object3D | null = o; n && n !== root; n = n.parent) if (!n.visible) return false;
  return true;
};
const versionsOf = (g: BufferGeometry) => Object.values(g.attributes).map((a) => ("version" in a ? (a as { version: number }).version : 0));

export function mergeStaticMeshes(root: Object3D, run: (seconds: number) => void, sampleSeconds = 24): MergeResult {
  root.updateMatrixWorld(true);
  const watches: Watch[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m as { isInstancedMesh?: boolean }).isInstancedMesh || (m as { isSkinnedMesh?: boolean }).isSkinnedMesh) return;
    if (Array.isArray(m.material) || m.morphTargetInfluences?.length || !m.geometry?.attributes.position) return;
    const local = relativeMatrix(m, root, new Matrix4()).clone();
    // A mirrored part would turn inside out once baked (its triangles wind the other way).
    if (local.determinant() <= 0) return;
    watches.push({ mesh: m, local, visible: chainVisible(m, root), versions: versionsOf(m.geometry) });
  });
  const before = watches.length;
  if (before < 8) return { before, after: before };

  // Watch it run: anything that changes in any sample is animated.
  const moving = new Set<Mesh>();
  const tmp = new Matrix4();
  const steps = Math.ceil(sampleSeconds / 0.25);
  for (let i = 0; i < steps; i++) {
    run(0.25);
    root.updateMatrixWorld(true);
    for (const w of watches) {
      if (moving.has(w.mesh)) continue;
      const v = versionsOf(w.mesh.geometry);
      if (!relativeMatrix(w.mesh, root, tmp).equals(w.local) || chainVisible(w.mesh, root) !== w.visible
        || v.some((x, k) => x !== w.versions[k]) || v.length !== w.versions.length) moving.add(w.mesh);
    }
  }

  // Merge the still, visible ones by material and vertex layout.
  const groups = new Map<string, Watch[]>();
  for (const w of watches) {
    if (moving.has(w.mesh) || !w.visible || !w.mesh.parent) continue;
    const g = w.mesh.geometry;
    const key = [(w.mesh.material as Material).uuid, Object.keys(g.attributes).sort().join(","), g.index ? "i" : "n",
      w.mesh.castShadow, w.mesh.receiveShadow, w.mesh.renderOrder, w.mesh.frustumCulled].join("|");
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push(w);
  }
  const replaced = new Set<Mesh>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const parts = list.map((w) => {
      const g = w.mesh.geometry.clone();
      g.applyMatrix4(w.local);
      // mergeGeometries needs matching attribute sets; groups would split draws again.
      g.clearGroups();
      return g;
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const first = list[0].mesh;
    const mesh = new Mesh(merged, first.material);
    Object.assign(mesh, { castShadow: first.castShadow, receiveShadow: first.receiveShadow, renderOrder: first.renderOrder, frustumCulled: first.frustumCulled });
    mesh.name = `merged:${(first.material as Material).name || (first.material as Material).type}`;
    root.add(mesh);
    for (const w of list) { w.mesh.removeFromParent(); replaced.add(w.mesh); }
  }

  // Free geometry nothing else uses any more.
  const stillUsed = new Set<BufferGeometry>();
  root.traverse((o) => { const m = o as Mesh; if (m.isMesh) stillUsed.add(m.geometry); });
  for (const m of replaced) if (!stillUsed.has(m.geometry)) m.geometry.dispose();

  let after = 0;
  root.traverse((o) => { if ((o as Mesh).isMesh) after++; });
  return { before, after };
}
