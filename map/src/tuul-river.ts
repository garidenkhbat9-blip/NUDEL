import type { Map } from "maplibre-gl";
import { ModuleLayer, WaterLayer, localPosition, type LayerModule, type ModuleContext, type Origin } from "maplibre-landmarks";
import { BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The Tuul through Ulaanbaatar: lit water over the map's rivers and lakes, and a red suspension
 * bridge (International Orange, after the Studio's "Туулын Дүүжин Гүүр" module) at each of the
 * Tuul's road bridges in the city. Both show only close in (zoom 13+), so far from the city
 * nothing is drawn. Neither asks for frames of its own: the water's ripples move while the map
 * moves and rest when it rests, so an idle map is never redrawn for them.
 */
const WATER_ID = "nudel-tuul-water";
const BRIDGES_ID = "nudel-tuul-bridges";
const MIN_ZOOM = 13;

/** The Tuul's road bridges in the city (OpenStreetMap, bridge ways crossing the river). */
export const TUUL_BRIDGES: { name: string; a: [number, number]; b: [number, number]; width: number }[] = [
  { name: "Яармаг", a: [106.78431, 47.87287], b: [106.78423, 47.87559], width: 24 },
  { name: "Хан-Уул", a: [106.83619, 47.88275], b: [106.83499, 47.88617], width: 18 },
  { name: "Зайсан", a: [106.86416, 47.8862], b: [106.86409, 47.88852], width: 30 },
  { name: "Туулын гүүр", a: [106.91022, 47.88877], b: [106.90951, 47.89071], width: 22 },
  { name: "Нисэх", a: [106.93993, 47.88606], b: [106.93909, 47.88857], width: 16 },
  { name: "Зүүн (их зам)", a: [107.06203, 47.89093], b: [107.05956, 47.89291], width: 22 },
  { name: "Зүүн", a: [107.06569, 47.89277], b: [107.0644, 47.89502], width: 14 },
];

const M_PER_DEG_LAT = 111_320;

/** One suspension bridge, length along X (centred), width along Z, deck on the ground (y 0). */
export function bridgeGeometry(length: number, width: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const g = new BoxGeometry(sx, sy, sz);
    g.translate(x, y, z);
    parts.push(g);
  };
  const half = length / 2;
  const tower = Math.min(half * 0.62, half - 12); // towers stand over the river's banks
  const height = Math.max(26, Math.min(55, length * 0.15));
  const side = width / 2 + 1.2;
  // Edge girders (the roadway itself is the map's own road between them).
  for (const z of [-side, side]) box(length, 1.5, 0.9, 0, 0.75, z);
  // Two towers: twin legs and three portal struts each.
  for (const x of [-tower, tower]) {
    for (const z of [-side, side]) box(2.4, height, 2.4, x, height / 2, z);
    for (const y of [height * 0.42, height * 0.7, height * 0.96]) box(1.8, 1.6, side * 2, x, y, 0);
  }
  // Main cables: from the deck ends up to the tower tops, sagging between the towers.
  const sag = (x: number): number => {
    const ax = Math.abs(x);
    if (ax <= tower) return height * 0.2 + (height * 0.78) * (ax / tower) ** 2;
    const t = (ax - tower) / (half - tower);
    return height * 0.98 - (height * 0.98 - 1.5) * t ** 1.4;
  };
  for (const z of [-side, side]) {
    const points: Vector3[] = [];
    for (let i = 0; i <= 64; i++) { const x = -half + (length * i) / 64; points.push(new Vector3(x, sag(x), z)); }
    parts.push(new TubeGeometry(new CatmullRomCurve3(points), 96, 0.55, 6, false));
    // Suspenders every ~9 m.
    const count = Math.floor(length / 9);
    for (let i = 1; i < count; i++) {
      const x = -half + (length * i) / count;
      if (Math.abs(Math.abs(x) - tower) < 3) continue;
      const top = sag(x);
      if (top > 2) box(0.25, top - 1.5, 0.25, x, 1.5 + (top - 1.5) / 2, z);
    }
  }
  const merged = mergeGeometries(parts.map(p => p.toNonIndexed()), false)!;
  parts.forEach(p => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

class TuulBridges implements LayerModule {
  private ctx?: ModuleContext;
  private readonly root = new Group();
  private readonly material = new MeshStandardMaterial({ color: new Color("#C0362C"), metalness: 0.35, roughness: 0.45 });
  private readonly bridges = TUUL_BRIDGES.map(bridge => {
    const lat = (bridge.a[1] + bridge.b[1]) / 2;
    const mPerLng = M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
    const dx = (bridge.b[0] - bridge.a[0]) * mPerLng;
    const dz = -(bridge.b[1] - bridge.a[1]) * M_PER_DEG_LAT;
    const length = Math.hypot(dx, dz);
    const mesh = new Mesh(bridgeGeometry(length, bridge.width), this.material);
    mesh.rotation.y = -Math.atan2(dz, dx);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = true;
    const centre: [number, number] = [(bridge.a[0] + bridge.b[0]) / 2, lat];
    return { mesh, centre, radius: length / 2 + 60 };
  });

  onAdd(ctx: ModuleContext): void {
    this.ctx = ctx;
    for (const { mesh } of this.bridges) this.root.add(mesh);
    ctx.scene.add(this.root);
  }

  update(): void { /* fixed data */ }

  place(origin: Origin): void {
    const map = this.ctx!.map;
    const canvas = map.getCanvas();
    for (const bridge of this.bridges) {
      // Only bridges near the screen are drawn.
      const screen = map.project(bridge.centre);
      const pad = 400;
      bridge.mesh.visible = screen.x > -pad && screen.y > -pad
        && screen.x < canvas.clientWidth + pad && screen.y < canvas.clientHeight + pad;
      if (!bridge.mesh.visible) continue;
      const [x, , z] = localPosition(origin, bridge.centre);
      const ground = map.getTerrain() ? map.queryTerrainElevation(bridge.centre) ?? 0 : 0;
      bridge.mesh.position.set(x, ground, z);
    }
  }

  themeChanged(theme: string): void {
    // Neon Night: the red glows a little so the bridges read against the dark water.
    const night = theme === "night" || theme === "dusk";
    this.material.emissive.set(night ? "#7A1A12" : "#000000");
    this.material.emissiveIntensity = night ? 0.9 : 0;
    this.ctx?.requestRepaint();
  }

  onRemove(): void {
    this.root.removeFromParent();
    for (const { mesh } of this.bridges) mesh.geometry.dispose();
    this.material.dispose();
  }
}

const installed = new WeakMap<Map, { water?: WaterLayer; bridges?: ModuleLayer }>();

/** Adds the water and the bridges (again after a style swap); safe to call on every style load. */
export function installTuulRiver(map: Map): void {
  const firstLabel = map.getStyle().layers?.find(layer => layer.type === "symbol")?.id;
  const mine = installed.get(map) ?? {};
  installed.set(map, mine);
  if (!map.getLayer(WATER_ID) && map.getSource("openmaptiles")) {
    const water = new WaterLayer({ id: WATER_ID, source: "openmaptiles", sourceLayer: "water", minZoom: MIN_ZOOM, waves: 0.6 });
    // The ripples follow the map's own frames: no frames are asked for while the map rests.
    const module = (water as unknown as { module: { frame?: (t: number) => boolean | number } }).module;
    const frame = module.frame?.bind(module);
    if (frame) module.frame = (time: number) => { frame(time); return false; };
    map.addLayer(water, firstLabel);
    mine.water = water;
  }
  if (!map.getLayer(BRIDGES_ID)) {
    const bridges = new ModuleLayer(BRIDGES_ID, new TuulBridges(), { minZoom: MIN_ZOOM });
    map.addLayer(bridges, firstLabel);
    mine.bridges = bridges;
  }
  if (!ordered.has(map)) {
    ordered.add(map);
    map.on("styledata", () => keepBridgesOverRoads(map));
  }
  keepBridgesOverRoads(map);
}

const ordered = new WeakSet<Map>();
/**
 * Road layers (the kinetic road markings among them) are added after the bridges; flat layers
 * drawn later paint over 3D ones, so the road would show through the towers. Keep the bridges
 * after every flat layer and before the first label.
 */
function keepBridgesOverRoads(map: Map): void {
  if (!map.getLayer(BRIDGES_ID)) return;
  const order = map.getLayersOrder();
  const flat = (id: string) => !["symbol", "custom", "fill-extrusion"].includes(map.getLayer(id)?.type ?? "");
  let lastFlat = -1;
  order.forEach((id, i) => { if (flat(id)) lastFlat = i; });
  if (order.indexOf(BRIDGES_ID) > lastFlat) return;
  const target = order.slice(lastFlat + 1).find(id => map.getLayer(id)?.type === "symbol");
  map.moveLayer(BRIDGES_ID, target);
}
