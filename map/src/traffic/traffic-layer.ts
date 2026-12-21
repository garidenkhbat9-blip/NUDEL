import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3,
  type Material, type Mesh,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Map as MlMap } from "maplibre-gl";
import { ModuleLayer, viewStateOf, type LayerModule, type ModuleContext, type Origin, type ViewState } from "maplibre-landmarks";
import { createSupercar, SUPERCAR_PRESETS, type SupercarVariant } from "./supercar-factory";
import { buildLanes, carBudget, pointAt, type Lane, type RoadLine } from "./road-network";
import { KINETIC_CLASSES } from "./road-spec";

/**
 * Two-way traffic on the city's real streets, using the kinetic boulevard's supercars.
 * Cars keep right, follow lane centres computed from the visible road geometry and loop
 * back in from the street ends. All cars share a handful of instanced meshes, so the draw
 * call count stays fixed however many cars drive.
 */

const ROAD_LAYERS = ["road_motorway", "road_trunk_primary", "road_secondary_tertiary", "road_minor", "road_link",
  "bridge_motorway", "bridge_trunk_primary", "bridge_secondary_tertiary", "bridge_street", "bridge_link"];
const VARIANTS: SupercarVariant[] = ["hyper-wedge", "aero-gt", "bugatti-speedster"];
/** Real cars are ~4.6 m long; the boulevard's model is 3.18 m at scale 1. */
const CAR_SCALE = 1.45;
/** Gap kept to the car ahead in the same lane, metres. */
const SAFE_GAP = 14;
/** Seconds a car takes to appear or vanish at a street end. */
const FADE = 0.6;
const MIN_ZOOM = 15;
const PAINT_SENTINEL = "#010203";

/** Mercator helpers matching maplibre-landmarks (unit-square world). */
const mercX = (lng: number) => (180 + lng) / 360;
const mercY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
const unitsPerMetre = (lat: number) => 1 / (2 * Math.PI * 6371008.8 * Math.cos((lat * Math.PI) / 180));

interface Car { lane: number; s: number; speed: number; variant: number; color: Color; age: number; leaving: number }
interface Frame { x: number; y: number; k: number }

/** One instanced mesh per material of one car variant. */
interface VariantMeshes { meshes: InstancedMesh[]; paint: InstancedMesh[]; setLights(level: number): void }

function prepareGeometry(geometry: BufferGeometry): BufferGeometry {
  // mergeGeometries needs identical attribute sets and index mode across parts.
  const g = geometry.index ? geometry : geometry.setIndex([...Array(geometry.getAttribute("position").count).keys()]);
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  if (!g.getAttribute("uv")) g.setAttribute("uv", new BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2));
  for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
  g.morphAttributes = {};
  return g;
}

/** Bakes one supercar variant into per-material instanced meshes; the paint takes per-car colours. */
function buildVariant(variant: SupercarVariant, capacity: number): VariantMeshes {
  const preset = SUPERCAR_PRESETS.find((p) => p.variant === variant) ?? SUPERCAR_PRESETS[0];
  // A sentinel paint colour identifies the body material after baking; it is then set to white
  // so each instance's colour shows unchanged.
  const car = createSupercar({ ...preset, variant, color: PAINT_SENTINEL, scale: CAR_SCALE, initialLightIntensity: 0 });
  car.group.updateMatrixWorld(true);
  const parts = new Map<Material, BufferGeometry[]>();
  car.group.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = prepareGeometry(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const list = parts.get(mesh.material) ?? [];
    list.push(g);
    parts.set(mesh.material, list);
  });
  const meshes: InstancedMesh[] = [];
  const paint: InstancedMesh[] = [];
  for (const [material, geometries] of parts) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const inst = new InstancedMesh(merged, material, capacity);
    inst.count = 0;
    inst.frustumCulled = false;
    const colour = (material as { color?: Color }).color;
    if (colour && colour.getHex() === new Color(PAINT_SENTINEL).getHex()) {
      colour.set(0xffffff);
      inst.setColorAt(0, new Color());
      paint.push(inst);
    }
    meshes.push(inst);
  }
  return { meshes, paint, setLights: (level) => car.setLightIntensity(level) };
}

class TrafficModule implements LayerModule {
  private context?: ModuleContext;
  private readonly root = new Group();
  private variants: VariantMeshes[] = [];
  private lanes: Lane[] = [];
  private frame0?: Frame;
  private cars: Car[] = [];
  private last = 0;
  private capacity: number;
  private night = false;
  enabled = true;
  private readonly reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly palette = SUPERCAR_PRESETS.map((p) => new Color(p.color));

  constructor(capacity: number) { this.capacity = capacity; }

  onAdd(context: ModuleContext): void {
    this.context = context;
    this.variants = VARIANTS.map((v) => buildVariant(v, this.capacity));
    for (const v of this.variants) { v.setLights(this.night ? 1 : 0); this.root.add(...v.meshes); }
    context.scene.add(this.root);
  }

  setNight(night: boolean): void {
    this.night = night;
    for (const v of this.variants) v.setLights(night ? 1 : 0);
    this.context?.requestRepaint();
  }

  /** Rebuilds the lane network from the roads now on screen (debounced after the camera settles). */
  update(view: ViewState): void {
    const map = this.context?.map;
    if (!map || !this.enabled || view.zoom < MIN_ZOOM) { this.lanes = []; this.cars = []; return; }
    const layers = ROAD_LAYERS.filter((id) => map.getLayer(id));
    if (!layers.length) return;
    const [lng, lat] = view.center;
    const frame: Frame = { x: mercX(lng), y: mercY(lat), k: unitsPerMetre(lat) };
    const toLocal = ([lo, la]: number[]): [number, number] => [(mercX(lo) - frame.x) / frame.k, (mercY(la) - frame.y) / frame.k];
    const lines: RoadLine[] = [];
    // Minor streets join only when close enough to read them.
    const classes = new Set(view.zoom >= 16.2 ? KINETIC_CLASSES : KINETIC_CLASSES.filter((c) => c !== "minor"));
    for (const f of map.queryRenderedFeatures({ layers })) {
      const cls = String(f.properties?.class ?? "");
      if (!classes.has(cls) || f.properties?.brunnel === "tunnel") continue;
      const oneway = Number(f.properties?.oneway ?? 0);
      const g = f.geometry;
      const parts = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
      for (const part of parts) if (part.length > 1) lines.push({ points: part.map(toLocal), cls, oneway });
    }
    // Keep cars on screen where they are: re-anchor them onto the closest new lane.
    const previous = this.cars.map((c) => this.mercatorOf(c)).filter(Boolean) as { mx: number; my: number; color: Color; variant: number }[];
    this.frame0 = frame;
    this.lanes = buildLanes(lines);
    const target = carBudget(this.lanes, this.capacity);
    this.cars = [];
    for (const p of previous.slice(0, target)) {
      const placed = this.nearestOnLanes([(p.mx - frame.x) / frame.k, (p.my - frame.y) / frame.k]);
      if (placed) this.cars.push({ ...placed, speed: this.lanes[placed.lane].speed * (0.92 + Math.random() * 0.16), variant: p.variant, color: p.color, age: FADE, leaving: 0 });
    }
    while (this.cars.length < target && this.spawn(true)) { /* fill to budget */ }
    this.context?.requestRepaint();
  }

  /** Car position in mercator, for re-anchoring after a network rebuild. */
  private mercatorOf(c: Car): { mx: number; my: number; color: Color; variant: number } | null {
    const lane = this.lanes[c.lane];
    const f = this.frame0;
    if (!lane || !f) return null;
    const p = pointAt(lane, c.s);
    return { mx: f.x + p.x * f.k, my: f.y + p.z * f.k, color: c.color, variant: c.variant };
  }

  private nearestOnLanes([x, z]: [number, number]): { lane: number; s: number } | null {
    let best: { lane: number; s: number; d: number } | null = null;
    this.lanes.forEach((lane, li) => {
      for (let i = 1; i < lane.points.length; i++) {
        const a = lane.points[i - 1];
        const b = lane.points[i];
        const sx = b[0] - a[0];
        const sz = b[1] - a[1];
        const len2 = sx * sx + sz * sz || 1;
        const u = Math.max(0, Math.min(1, ((x - a[0]) * sx + (z - a[1]) * sz) / len2));
        const d = Math.hypot(a[0] + sx * u - x, a[1] + sz * u - z);
        if (!best || d < best.d) best = { lane: li, s: lane.cum[i - 1] + Math.sqrt(len2) * u, d };
      }
    });
    const found = best as { lane: number; s: number; d: number } | null;
    return found && found.d < 25 ? { lane: found.lane, s: found.s } : null;
  }

  /** Adds a car on a random lane (weighted by length) where there is room; anywhere along it at start-up. */
  private spawn(anywhere: boolean): boolean {
    const total = this.lanes.reduce((a, l) => a + l.length, 0);
    if (!total) return false;
    for (let attempt = 0; attempt < 12; attempt++) {
      let r = Math.random() * total;
      const lane = Math.max(0, this.lanes.findIndex((l) => (r -= l.length) <= 0));
      const s = anywhere ? Math.random() * this.lanes[lane].length : 0;
      if (this.cars.some((c) => c.lane === lane && Math.abs(c.s - s) < SAFE_GAP * 1.5)) continue;
      this.cars.push({
        lane, s, speed: this.lanes[lane].speed * (0.92 + Math.random() * 0.16),
        variant: Math.floor(Math.random() * VARIANTS.length),
        color: this.palette[Math.floor(Math.random() * this.palette.length)],
        age: anywhere ? FADE : 0, leaving: 0,
      });
      return true;
    }
    return false;
  }

  frame(time: number): boolean | number {
    const dt = this.last ? Math.min(0.1, (time - this.last) / 1000) : 0;
    this.last = time;
    if (!this.cars.length || !this.enabled || this.reducedMotion) { this.last = 0; return false; }
    const byLane = new Map<number, Car[]>();
    for (const c of this.cars) { const l = byLane.get(c.lane) ?? []; l.push(c); byLane.set(c.lane, l); }
    for (const list of byLane.values()) {
      list.sort((a, b) => b.s - a.s);
      list.forEach((car, i) => {
        const ahead = list[i - 1];
        // Adaptive cruise: slow down behind a slower car, never close the safe gap.
        const room = ahead ? ahead.s - car.s - SAFE_GAP : Infinity;
        const v = room < 0 ? 0 : Math.min(car.speed, room / Math.max(dt, 0.016));
        car.s += v * dt;
        car.age += dt;
      });
    }
    for (const car of this.cars) {
      const lane = this.lanes[car.lane];
      if (lane && car.s > lane.length - 6) car.leaving += dt;
    }
    // Cars that reached a street end fade out and re-enter on another street.
    const before = this.cars.length;
    this.cars = this.cars.filter((c) => c.leaving < FADE);
    for (let i = this.cars.length; i < before; i++) this.spawn(false);
    // ~30 frames per second is smooth for traffic and kinder to phone batteries than 60.
    return 33;
  }

  place(origin: Origin): void {
    const f = this.frame0;
    for (const v of this.variants) for (const m of v.meshes) m.count = 0;
    if (!f || !this.enabled) return;
    const counts = this.variants.map(() => 0);
    for (const car of this.cars) {
      const lane = this.lanes[car.lane];
      if (!lane) continue;
      const p = pointAt(lane, car.s);
      // Anchor frame (metres) → mercator → this frame's local metres.
      const x = (f.x + p.x * f.k - origin.x) / origin.scale;
      const z = (f.y + p.z * f.k - origin.y) / origin.scale;
      const appear = Math.min(1, car.age / FADE) * (1 - Math.min(1, car.leaving / FADE));
      position.set(x, 0, z);
      // The model's nose is +X: turn it toward the lane direction (x east, z south).
      quaternion.setFromAxisAngle(up, Math.atan2(-p.dz, p.dx));
      scale.setScalar(Math.max(0.001, appear));
      matrix.compose(position, quaternion, scale);
      const v = this.variants[car.variant];
      const i = counts[car.variant]++;
      for (const m of v.meshes) {
        if (i >= m.instanceMatrix.count) continue;
        m.setMatrixAt(i, matrix);
      }
      for (const m of v.paint) m.setColorAt(i, car.color);
    }
    this.variants.forEach((v, vi) => {
      for (const m of v.meshes) {
        m.count = Math.min(counts[vi], m.instanceMatrix.count);
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    });
  }

  onRemove(): void {
    this.context?.scene.remove(this.root);
    for (const v of this.variants) for (const m of v.meshes) { m.geometry.dispose(); m.dispose(); }
    this.variants = [];
    this.context = undefined;
  }

  get carCount(): number { return this.cars.length; }
  get laneCount(): number { return this.lanes.length; }
}

const up = new Vector3(0, 1, 0);
const position = new Vector3();
const quaternion = new Quaternion();
const scale = new Vector3();
const matrix = new Matrix4();

/** Phones get fewer cars than desktops. */
export function trafficCapacity(): number {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return coarse ? 16 : 36;
}

export class TrafficLayer extends ModuleLayer {
  private readonly traffic: TrafficModule;
  constructor(capacity = trafficCapacity()) {
    const traffic = new TrafficModule(capacity);
    super("runub-traffic", traffic, { debounceMs: 150, minZoom: MIN_ZOOM });
    this.traffic = traffic;
  }
  setNight(night: boolean): void { this.traffic.setNight(night); }
  /** Rebuild lanes now (e.g. after the style or tiles changed). */
  refresh(map: MlMap): void { this.traffic.update(viewStateOf(map)); }
  get stats() { return { cars: this.traffic.carCount, lanes: this.traffic.laneCount }; }
}
