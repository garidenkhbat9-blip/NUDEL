import {
  Box3, Box3Helper, BufferGeometry, Color, Float32BufferAttribute, Group, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, PMREMGenerator, RingGeometry, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { CustomRenderMethodInput, Map as MlMap } from "maplibre-gl";
import { isScheduledNow, showPhase } from "./schedule";
import { ModuleLayer, THEMES, localPosition, type LayerModule, type ModuleContext, type Theme } from "maplibre-landmarks";
import type { Origin } from "maplibre-landmarks";
import { instantiate, type ModelCache } from "./asset-loader";
import { placedSize, type PlacedObject } from "./model";
import { pickNearest, projectPoint, type PickCandidate } from "./screen-pick";
import { defaultModuleSettings, isModuleAsset, moduleById, type ModuleRuntime } from "../modules/registry";
import type { AtmosphereMode } from "../modules/vendor/types/modules";

const SELECT_COLOR = new Color("#4FD8EB");
const ROTATE_COLOR = new Color("#70E4C4");
const hitBox = new Box3();
const hitCentre = new Vector3();
const hitSize = new Vector3();
const DEG = Math.PI / 180;
/** Redraw rate while an animated object is on screen: 30 a second is smooth and halves the work. */
const ANIMATION_FRAME_MS = 33;
/** Moving bodies off screen (a robot walking its route) still move, at 2 redraws a second. */
const OFFSCREEN_TICK_MS = 500;
/** A show waiting for its start time is checked this often. */
const SHOW_CHECK_MS = 5000;

/**
 * How placed objects sit in the NUDEL city at each time of day. The shared light rig already follows
 * the map (setTheme); the neutral room reflections used for glass and metal must dim with it, or a
 * model glows like noon at night. Shadows use the map's own building-shadow colours.
 */
const LOOK: Record<Theme, { reflections: number; shadow: string; shadowOpacity: number; atmosphere: AtmosphereMode }> = {
  day: { reflections: 1, shadow: "#283B58", shadowOpacity: 0.3, atmosphere: "day" },
  dawn: { reflections: 0.55, shadow: "#1B2740", shadowOpacity: 0.36, atmosphere: "golden" },
  dusk: { reflections: 0.45, shadow: "#141E33", shadowOpacity: 0.4, atmosphere: "golden" },
  night: { reflections: 0.12, shadow: "#040C1A", shadowOpacity: 0.48, atmosphere: "night" },
};

interface Node {
  object: PlacedObject;
  holder: Group;
  /** Footprint in metres at scale 1, once known. */
  size?: [number, number, number];
  /** Live module (built-in NUDEL scene), when this placement is one. */
  runtime?: ModuleRuntime;
  /** Settings the runtime was built with (preset, route); a change rebuilds it. */
  builtKey?: string;
  appliedAtmosphere?: AtmosphereMode;
  appliedSpeed?: number;
  /** Ground shadow cast away from the sun, like the map's own buildings. */
  shadow?: Mesh;
  shadowKey?: string;
  /** A show (the UFO) is playing its scheduled run now. */
  showRunning?: boolean;
  /** The model or module itself (the holder's child), hidden while far off screen. */
  content?: Object3D;
}

/** What, if changed, needs the module's scene rebuilt (its code reads these only at creation). */
const buildKey = (o: PlacedObject) => JSON.stringify([o.module?.preset ?? 0, o.module?.route ?? null]);

/** Convex hull of 2-D points (monotone chain), anticlockwise. */
function hull2d(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = []; const upper: [number, number][] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop(); lower.push(p); }
  for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop(); upper.push(p); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Mercator helpers matching maplibre-landmarks (unit square world, metres via scale at latitude). */
const mercX = (lng: number) => (180 + lng) / 360;
const mercY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
const unitsPerMetre = (lat: number) => 1 / (2 * Math.PI * 6371008.8 * Math.cos(lat * DEG));

class ObjectsModule implements LayerModule {
  readonly root = new Group();
  readonly nodes = new Map<string, Node>();
  selectedId: string | null = null;
  context?: ModuleContext;
  mapAtmosphere: AtmosphereMode = "day";
  /** While a route is edited, its pins are the handles: hide the resize handle and outline. */
  routeEditing = false;
  onModelError?: (object: PlacedObject, error: unknown) => void;
  onModuleSize?: (assetId: string, size: [number, number, number]) => void;
  onBuilt?: (objectId: string) => void;
  private envReady = false;
  private theme: Theme = "day";
  private readonly shadowMaterial = new MeshBasicMaterial({
    color: LOOK.day.shadow, transparent: true, opacity: LOOK.day.shadowOpacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  private lastFrame = 0;
  private readonly started = performance.now();
  /** Ground height (m) under a point: the map's terrain, 0 in the flat city. */
  groundAt?: (lng: number, lat: number) => number;
  /** The map's camera (mercator → clip) and canvas size, from the last render: for on-screen tests. */
  viewMatrix?: ArrayLike<number>;
  viewSize: [number, number] = [0, 0];
  /** Builds run one at a time (nearest the camera first), so the page never freezes for long. */
  private buildQueue: Node[] = [];
  private building = false;
  /** Objects join the scene only once it is on the map, so their shaders compile before they show. */
  private markAttached: () => void = () => {};
  private attached = new Promise<void>((resolve) => { this.markAttached = resolve; });

  private readonly selection = new Group();
  private readonly ring: Mesh;
  private readonly stem: Line;
  private readonly box = new Box3();
  private readonly boxHelper: Box3Helper;
  private readonly handle: Mesh;
  /** Mint knob on the ring, in front of the object: drag it around to turn the object. */
  private readonly rotateHandle: Mesh;
  private readonly cache: ModelCache;
  /** Origin of the last frame, to turn scene metres back into mercator for hit tests. */
  lastOrigin?: Origin;
  /** Scene position of the resize handle when one is shown. */
  readonly handlePosition = new Vector3();
  handleVisible = false;
  /** Scene position of the rotate handle when one is shown. */
  readonly rotatePosition = new Vector3();
  rotateVisible = false;

  constructor(cache: ModelCache) {
    this.cache = cache;
    const overlay = { color: SELECT_COLOR, transparent: true, depthTest: false, depthWrite: false };
    this.ring = new Mesh(new RingGeometry(0.86, 1, 64), new MeshBasicMaterial({ ...overlay, opacity: 0.9, side: 2 }));
    this.ring.rotation.x = -Math.PI / 2;
    this.stem = new Line(
      new BufferGeometry().setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3)),
      new LineBasicMaterial({ ...overlay, opacity: 0.7 }),
    );
    this.boxHelper = new Box3Helper(this.box, SELECT_COLOR);
    Object.assign(this.boxHelper.material as LineBasicMaterial, { transparent: true, opacity: 0.85, depthTest: false });
    this.handle = new Mesh(new SphereGeometry(1, 16, 12), new MeshBasicMaterial({ ...overlay, color: 0xffffff }));
    this.rotateHandle = new Mesh(new SphereGeometry(1, 16, 12), new MeshBasicMaterial({ ...overlay, color: ROTATE_COLOR }));
    for (const o of [this.ring, this.stem, this.boxHelper, this.handle, this.rotateHandle]) o.renderOrder = 10;
    this.selection.add(this.ring, this.stem, this.boxHelper, this.handle, this.rotateHandle);
    this.selection.visible = false;
  }

  onAdd(context: ModuleContext): void {
    this.context = context;
    context.scene.add(this.root, this.selection);
    this.themeChanged(context.core.theme);
    this.markAttached();
  }

  /** The map switched day/night (Studio's Цаг): match its light, reflections, shadows and modules. */
  themeChanged(theme: Theme): void {
    this.theme = theme;
    const look = LOOK[theme] ?? LOOK.day;
    if (this.context) this.context.scene.environmentIntensity = look.reflections;
    this.shadowMaterial.color.set(look.shadow);
    this.shadowMaterial.opacity = look.shadowOpacity;
    this.mapAtmosphere = look.atmosphere;
    for (const node of this.nodes.values()) node.shadowKey = undefined;
    this.context?.requestRepaint();
  }

  update(): void {}

  /**
   * The modules' glass and metal were designed with an environment map; give this layer's scene
   * one (a neutral room), generated inside MapLibre's render callback where GL state may be touched.
   */
  prepareEnvironment(): void {
    if (this.envReady || !this.context) return;
    const renderer = this.context.core.renderer;
    if (!(renderer instanceof WebGLRenderer)) { this.envReady = true; return; }
    const pmrem = new PMREMGenerator(renderer);
    this.context.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.context.scene.environmentIntensity = (LOOK[this.theme] ?? LOOK.day).reflections;
    pmrem.dispose();
    renderer.resetState();
    this.envReady = true;
  }

  maxAnisotropy(): number {
    const renderer = this.context?.core.renderer;
    return renderer instanceof WebGLRenderer ? renderer.capabilities.getMaxAnisotropy() : 8;
  }

  /**
   * Advances the live modules and says when the map should draw again. Each animation frame
   * redraws the whole map, so: 30 frames a second while an animated object is on screen, a slow
   * tick (2 a second) while only off-screen moving bodies (a robot, a ship) need to go on, and
   * none when nothing animated is around, so the map rests and panning stays smooth.
   */
  frame(time: number): boolean | number {
    const dt = this.lastFrame ? Math.min(0.6, (time - this.lastFrame) / 1000) : 0;
    this.lastFrame = time;
    const elapsed = (time - this.started) / 1000;
    let onScreen = false;
    let moving = false;
    let waiting = false;
    let revealed = false;
    for (const node of this.nodes.values()) {
      // The map's camera has no frustum for three.js to cull with: skip drawing what is off screen.
      if (node.content) {
        const show = node.object.id === this.selectedId || this.onScreen(node);
        // Came into view during this frame: draw once more so it does not wait for the next move.
        if (show && !node.content.visible) revealed = true;
        node.content.visible = show;
      }
      if (!node.runtime || !node.object.visible) continue;
      const cycle = node.runtime.cycleSeconds;
      if (cycle) {
        // A show arrives at its start time, plays once from the beginning and leaves.
        const phase = showPhase(node.object.schedule, cycle);
        if (phase !== null && !node.showRunning) node.runtime.setPhaseTime?.(phase);
        node.showRunning = phase !== null;
        node.holder.visible = !!node.size && (phase !== null || node.object.id === this.selectedId);
        // Off stage until its next show: look again every few seconds to catch its start.
        if (!node.holder.visible) { waiting ||= node.object.schedule?.on !== false; continue; }
      }
      const seen = node.content?.visible !== false && this.onScreen(node);
      // Still scenery off screen (a fountain) waits; moving bodies keep going their way.
      if (!seen && !node.runtime.hit) continue;
      node.runtime.update(dt, elapsed);
      if (seen) onScreen = true; else moving = true;
    }
    if (revealed) return true;
    if (onScreen) return ANIMATION_FRAME_MS;
    if (moving) return OFFSCREEN_TICK_MS;
    this.lastFrame = 0;
    if (waiting) return SHOW_CHECK_MS;
    return false;
  }

  /** Whether any part of the object (or of its moving body) is in or near the view. */
  private onScreen(node: Node): boolean {
    const m = this.viewMatrix; const origin = this.lastOrigin;
    const [w, h] = this.viewSize;
    if (!m || !origin || !w || !node.holder.visible) return false;
    let cx: number; let cy: number; let cz: number; let r: number;
    const hit = node.runtime?.hit;
    if (hit) {
      hitBox.setFromObject(hit);
      if (hitBox.isEmpty()) return false;
      hitBox.getCenter(hitCentre); hitBox.getSize(hitSize);
      [cx, cy, cz] = [hitCentre.x, hitCentre.y, hitCentre.z]; r = hitSize.length() / 2;
    } else {
      const size = node.size ? placedSize(node.size, node.object) : [50, 50, 50];
      const p = node.holder.position;
      [cx, cy, cz] = [p.x, p.y + size[1] / 2, p.z]; r = Math.hypot(size[0], size[1], size[2]) / 2;
    }
    const toMerc = (x: number, y: number, z: number): [number, number, number] => [origin.x + x * origin.scale, origin.y + z * origin.scale, y * origin.scale];
    const c = projectPoint(m, toMerc(cx, cy, cz), w, h);
    if (!c) return false;
    const e = projectPoint(m, toMerc(cx + r, cy, cz), w, h);
    const rp = e ? Math.hypot(e.x - c.x, e.y - c.y) : 0;
    const margin = Math.max(rp, 40);
    return c.x > -margin && c.x < w + margin && c.y > -margin && c.y < h + margin;
  }

  /** A sum of the ground heights under every object: changes when the terrain under them does. */
  groundSignature(): number {
    let sum = 0;
    for (const node of this.nodes.values()) sum += this.groundAt?.(node.object.lng, node.object.lat) ?? 0;
    return Math.round(sum * 10);
  }

  place(origin: Origin): void {
    this.lastOrigin = origin;
    for (const node of this.nodes.values()) {
      const o = node.object;
      // On the mountains around the city the ground is raised (the map's terrain); in the city it is 0.
      const ground = this.groundAt?.(o.lng, o.lat) ?? 0;
      const [x, groundY, z] = localPosition(origin, [o.lng, o.lat], ground);
      const y = localPosition(origin, [o.lng, o.lat], o.altitude + ground)[1];
      node.holder.position.set(x, y, z);
      // Heading turns clockwise seen from above; pitch tips the nose up; roll banks.
      node.holder.rotation.set(o.pitch * DEG, -o.heading * DEG, o.roll * DEG, "YXZ");
      const st = o.stretch ?? [1, 1, 1];
      node.holder.scale.set(o.scale * st[0], o.scale * st[1], o.scale * st[2]);
      // Outside its hours (or switched off) it leaves the city; the selected one stays to be edited.
      const cycle = node.runtime?.cycleSeconds;
      const inCity = cycle ? showPhase(o.schedule, cycle) !== null : isScheduledNow(o.schedule);
      node.holder.visible = o.visible && !!node.size && (inCity || o.id === this.selectedId);
      this.placeShadow(node, x, groundY, z);
      this.applyModuleSettings(node);
    }
    this.placeSelection(origin);
  }

  /**
   * The object's ground shadow: its footprint swept away from the sun by its height (the outline of
   * footprint and roof projected on the ground), in the map's building-shadow colour.
   */
  private placeShadow(node: Node, x: number, groundY: number, z: number): void {
    const o = node.object;
    const show = node.holder.visible && !node.runtime?.hit && o.altitude < 1;
    if (!show) { if (node.shadow) node.shadow.visible = false; return; }
    const [w, h, d] = placedSize(node.size!, o);
    const sun = THEMES[this.theme]?.sunDir ?? [-0.5, 1, 0.5];
    const flat = Math.hypot(sun[0], sun[2]) || 1;
    // Shadow length h / tan(elevation), kept short enough to read as a soft contact shadow.
    const length = Math.min(h * 0.6, (h * flat) / Math.max(0.2, sun[1]));
    const sx = (-sun[0] / flat) * length;
    const sz = (-sun[2] / flat) * length;
    const key = [w, d, h, o.heading, this.theme].map((v) => (typeof v === "number" ? v.toFixed(2) : v)).join(":");
    if (node.shadowKey !== key) {
      const t = -o.heading * DEG;
      const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([cx, cz]) =>
        [cx * Math.cos(t) + cz * Math.sin(t), -cx * Math.sin(t) + cz * Math.cos(t)] as [number, number]);
      const pts = hull2d([...corners, ...corners.map(([a, b]) => [a + sx, b + sz] as [number, number])]);
      // Shape is drawn in x/y; lying flat, its y becomes -z, so flip z.
      const shape = new Shape(pts.map(([a, b]) => new Vector2(a, -b)));
      node.shadow?.geometry.dispose();
      if (!node.shadow) {
        node.shadow = new Mesh(new ShapeGeometry(shape), this.shadowMaterial);
        node.shadow.rotation.x = -Math.PI / 2;
        node.shadow.renderOrder = 1;
        this.root.add(node.shadow);
      } else node.shadow.geometry = new ShapeGeometry(shape);
      node.shadowKey = key;
    }
    node.shadow!.position.set(x, groundY + 0.04, z);
    node.shadow!.visible = true;
  }

  private applyModuleSettings(node: Node): void {
    const runtime = node.runtime;
    const settings = node.object.module;
    if (!runtime || !settings) return;
    const atmosphere = settings.atmosphere === "auto" ? this.mapAtmosphere : settings.atmosphere;
    if (atmosphere !== node.appliedAtmosphere) { runtime.setAtmosphere?.(atmosphere); node.appliedAtmosphere = atmosphere; }
    if (settings.speed !== undefined && settings.speed !== node.appliedSpeed) { runtime.setSpeed?.(settings.speed); node.appliedSpeed = settings.speed; }
  }

  private placeSelection(origin: Origin): void {
    const node = this.selectedId ? this.nodes.get(this.selectedId) : undefined;
    if (!node?.size) { this.selection.visible = false; this.handleVisible = false; this.rotateVisible = false; return; }
    const o = node.object;
    const [w, h, d] = node.size;
    const [pw, , pd] = placedSize(node.size, o);
    const [x, , z] = localPosition(origin, [o.lng, o.lat], 0);
    const radius = Math.max(2, Math.max(pw, pd) / 2 * 1.2);
    // A route module's extent is its route line; a ring that size would cover the map.
    this.ring.visible = !node.runtime?.hit;
    this.ring.position.set(x, 0.05, z);
    this.ring.scale.setScalar(radius);
    this.stem.position.set(x, 0, z);
    this.stem.scale.set(1, Math.max(0.001, o.altitude), 1);
    this.stem.visible = o.altitude > 0.5;
    if (node.runtime) {
      // Animated modules move parts far outside their footprint: outline the footprint instead.
      // The holder's matrix already carries scale and stretch: outline the unscaled footprint.
      this.box.min.set(-w / 2, 0, -d / 2);
      this.box.max.set(w / 2, h, d / 2);
      node.holder.updateMatrixWorld(true);
      this.box.applyMatrix4(node.holder.matrixWorld);
    } else {
      node.holder.updateMatrixWorld(true);
      this.box.setFromObject(node.holder.children[0] ?? node.holder);
    }
    this.boxHelper.visible = !this.box.isEmpty() && !this.routeEditing;
    // Resize handle on the top corner of the outline; sized to stay grabbable at any zoom.
    this.handleVisible = this.boxHelper.visible && !o.locked;
    this.handlePosition.copy(this.box.max);
    this.handle.position.copy(this.handlePosition);
    this.handle.scale.setScalar(Math.max(0.6, radius * 0.035));
    this.handle.visible = this.handleVisible;
    // Rotate handle on the ring where the object's front (+x) points; heading turns clockwise.
    const turn = (o.heading * Math.PI) / 180;
    this.rotateVisible = this.ring.visible && !this.routeEditing && !o.locked;
    this.rotatePosition.set(x + Math.cos(turn) * radius, 0.05, z + Math.sin(turn) * radius);
    this.rotateHandle.position.copy(this.rotatePosition);
    this.rotateHandle.scale.setScalar(Math.max(0.6, radius * 0.06));
    this.rotateHandle.visible = this.rotateVisible;
    this.selection.visible = true;
  }

  sync(objects: readonly PlacedObject[], selectedId: string | null): void {
    const alive = new Set(objects.map((o) => o.id));
    for (const [id, node] of this.nodes) if (!alive.has(id)) this.drop(id, node);
    for (const object of objects) {
      const existing = this.nodes.get(object.id);
      const rebuild = existing?.runtime && buildKey(object) !== existing.builtKey;
      if (existing && existing.object.assetId === object.assetId && !rebuild) { existing.object = object; continue; }
      if (existing) this.drop(object.id, existing);
      const node: Node = { object, holder: new Group() };
      node.holder.name = object.id;
      this.nodes.set(object.id, node);
      this.root.add(node.holder);
      this.buildQueue.push(node);
    }
    this.selectedId = selectedId;
    void this.runBuilds();
    this.context?.requestRepaint();
  }

  /** Builds queued objects one by one, the one nearest the view first, a frame apart. */
  private async runBuilds(): Promise<void> {
    if (this.building) return;
    this.building = true;
    try {
      while (this.buildQueue.length) {
        const o = this.lastOrigin;
        if (o) {
          const d = (n: Node) => Math.hypot(mercX(n.object.lng) - o.x, mercY(n.object.lat) - o.y);
          this.buildQueue.sort((a, b) => (a.object.id === this.selectedId ? -1 : b.object.id === this.selectedId ? 1 : d(a) - d(b)));
        }
        const node = this.buildQueue.shift()!;
        if (this.nodes.get(node.object.id) !== node) continue;
        try {
          await this.build(node);
        } catch (error) {
          console.error("[Studio] object could not be built", error);
          this.onModelError?.(node.object, error);
        }
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
    } finally {
      this.building = false;
    }
  }

  private async build(node: Node): Promise<void> {
    const { object } = node;
    let content: Object3D;
    if (isModuleAsset(object.assetId)) {
      const def = moduleById(object.assetId);
      if (!def) throw new Error(`Unknown module ${object.assetId}`);
      const settings = object.module ?? defaultModuleSettings(def);
      const runtime = await def.create({ maxAnisotropy: this.maxAnisotropy(), settings });
      if (this.nodes.get(object.id) !== node) { runtime.dispose(); return; }
      node.runtime = runtime;
      node.builtKey = buildKey(object);
      node.size = runtime.size;
      content = runtime.root;
      this.onModuleSize?.(object.assetId, runtime.size);
    } else {
      const model = await this.cache.get(object.assetId);
      if (this.nodes.get(object.id) !== node) return;
      node.size = model.size;
      content = instantiate(model);
    }
    // Compile its shaders before it is drawn (in parallel where the browser can), so the first
    // frame it appears in does not freeze the page compiling them all at once.
    await this.attached;
    if (this.nodes.get(object.id) !== node) { node.runtime?.dispose(); return; }
    if (this.context) {
      const ready = this.context.core.warmUp(content, this.context.scene);
      this.context.requestRepaint();
      await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 8000))]);
      if (this.nodes.get(object.id) !== node) { node.runtime?.dispose(); return; }
    }
    node.holder.add(content);
    node.content = content;
    this.onBuilt?.(object.id);
    this.context?.requestRepaint();
  }

  private drop(id: string, node: Node): void {
    this.root.remove(node.holder);
    if (node.shadow) { this.root.remove(node.shadow); node.shadow.geometry.dispose(); }
    node.runtime?.dispose();
    this.nodes.delete(id);
  }

  runtime(id: string): ModuleRuntime | undefined { return this.nodes.get(id)?.runtime; }
  baseSize(id: string): [number, number, number] | undefined { return this.nodes.get(id)?.size; }

  onRemove(): void {
    for (const [id, node] of this.nodes) this.drop(id, node);
    this.context = undefined;
    this.attached = new Promise<void>((resolve) => { this.markAttached = resolve; });
    this.envReady = false;
  }
}

/** Draws placed objects with NUDEL's shared Three.js renderer and light rig; answers hit tests. */
export class ObjectsLayer extends ModuleLayer {
  private readonly objects: ObjectsModule;
  private matrix?: ArrayLike<number>;
  private mapRef?: MlMap;

  constructor(cache: ModelCache) {
    const objects = new ObjectsModule(cache);
    super("studio-objects", objects, { debounceMs: 16 });
    this.objects = objects;
  }

  set onModelError(handler: (object: PlacedObject, error: unknown) => void) { this.objects.onModelError = handler; }
  set onModuleSize(handler: (assetId: string, size: [number, number, number]) => void) { this.objects.onModuleSize = handler; }
  /** An object's model or module finished building (its size is now known). */
  set onBuilt(handler: (objectId: string) => void) { this.objects.onBuilt = handler; }

  /** Atmosphere that modules set to "follow the map" use (Studio's day/night choice). */
  setMapAtmosphere(mode: AtmosphereMode): void {
    this.objects.mapAtmosphere = mode;
    this.mapRef?.triggerRepaint();
  }

  setRouteEditing(on: boolean): void {
    this.objects.routeEditing = on;
    this.mapRef?.triggerRepaint();
  }

  /** The live module behind a placed object (for Inspector actions), if it is one and has loaded. */
  runtime(id: string): ModuleRuntime | undefined { return this.objects.runtime(id); }
  /** Size in metres of the object's asset at scale 1, once it has loaded. */
  baseSize(id: string): [number, number, number] | undefined { return this.objects.baseSize(id); }

  onAdd(map: MlMap, gl: WebGL2RenderingContext): void {
    this.mapRef = map;
    super.onAdd(map, gl);
    this.objects.groundAt = (lng, lat) => (map.getTerrain() ? map.queryTerrainElevation([lng, lat]) ?? 0 : 0);
    // The mountains' terrain comes and goes with the view (and its heights arrive tile by tile):
    // set the objects on the ground again whenever it changes.
    map.on("terrain", this.regroundSoon);
    map.on("idle", this.reground);
  }

  onRemove(map: MlMap, gl: WebGL2RenderingContext): void {
    map.off("terrain", this.regroundSoon);
    map.off("idle", this.reground);
    super.onRemove(map, gl);
  }

  private groundSeen = 0;
  private readonly regroundSoon = (): void => { this.groundSeen = Number.NaN; this.reground(); };
  private readonly reground = (): void => {
    const origin = this.objects.lastOrigin;
    if (!origin) return;
    const seen = this.objects.groundSignature();
    if (seen === this.groundSeen) return; // nothing moved under them: no extra frame
    this.groundSeen = seen;
    this.objects.place(origin);
    this.mapRef?.triggerRepaint();
  };

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    this.matrix = options.defaultProjectionData.mainMatrix;
    this.objects.viewMatrix = this.matrix;
    const canvas = this.mapRef?.getCanvas();
    if (canvas) this.objects.viewSize = [canvas.clientWidth, canvas.clientHeight];
    this.objects.prepareEnvironment();
    super.render(gl, options);
  }

  sync(objects: readonly PlacedObject[], selectedId: string | null): void {
    this.objects.sync(objects, selectedId);
    this.mapRef?.triggerRepaint();
  }

  /** Screen position (CSS px) of an object's centre, or null if unknown/off-camera. */
  screenPosition(id: string): { x: number; y: number } | null {
    const c = this.candidate(id);
    return c ? { x: c.center.x, y: c.center.y } : null;
  }

  /** Screen position of the selected object's resize handle, when shown. */
  handleScreen(): { x: number; y: number } | null {
    const o = this.objects.lastOrigin;
    const canvas = this.mapRef?.getCanvas();
    if (!o || !this.matrix || !canvas || !this.objects.handleVisible) return null;
    const p = this.objects.handlePosition;
    const hit = projectPoint(this.matrix, [o.x + p.x * o.scale, o.y + p.z * o.scale, p.y * o.scale], canvas.clientWidth, canvas.clientHeight);
    return hit ? { x: hit.x, y: hit.y } : null;
  }

  /** Screen position of the selected object's rotate handle, when shown. */
  rotateHandleScreen(): { x: number; y: number } | null {
    const o = this.objects.lastOrigin;
    const canvas = this.mapRef?.getCanvas();
    if (!o || !this.matrix || !canvas || !this.objects.rotateVisible) return null;
    const p = this.objects.rotatePosition;
    const hit = projectPoint(this.matrix, [o.x + p.x * o.scale, o.y + p.z * o.scale, p.y * o.scale], canvas.clientWidth, canvas.clientHeight);
    return hit ? { x: hit.x, y: hit.y } : null;
  }

  /** The visible object under a point in map-canvas CSS pixels. */
  pick(px: number, py: number): string | null {
    const candidates: PickCandidate[] = [];
    for (const id of this.objects.nodes.keys()) {
      const c = this.candidate(id);
      if (c) candidates.push(c);
    }
    return pickNearest(candidates, px, py);
  }

  private candidate(id: string): PickCandidate | null {
    const node = this.objects.nodes.get(id);
    const canvas = this.mapRef?.getCanvas();
    // A locked object is part of the map: clicks on it go to the map (select it from the Objects list).
    if (!node?.size || !node.object.visible || node.object.locked || !this.matrix || !canvas) return null;
    const hit = node.runtime?.hit;
    const origin = this.objects.lastOrigin;
    if (hit && origin) {
      // A moving body (robot, ship, tram cabin): hit-test where it is now, not the whole route.
      hitBox.setFromObject(hit);
      if (hitBox.isEmpty()) return null;
      const c = hitBox.getCenter(hitCentre);
      const r = hitBox.getSize(hitSize).length() / 2;
      const toMerc = (x: number, y: number, z: number): [number, number, number] => [origin.x + x * origin.scale, origin.y + z * origin.scale, y * origin.scale];
      const center = projectPoint(this.matrix, toMerc(c.x, c.y, c.z), canvas.clientWidth, canvas.clientHeight);
      const edge = projectPoint(this.matrix, toMerc(c.x + r, c.y, c.z), canvas.clientWidth, canvas.clientHeight);
      if (!center) return null;
      return { id, center, radiusPx: edge ? Math.hypot(edge.x - center.x, edge.y - center.y) : 0 };
    }
    const o = node.object;
    const [w, h, d] = placedSize(node.size, o);
    const k = unitsPerMetre(o.lat);
    const base: [number, number, number] = [mercX(o.lng), mercY(o.lat), (o.altitude + h / 2) * k];
    const center = projectPoint(this.matrix, base, canvas.clientWidth, canvas.clientHeight);
    if (!center) return null;
    const radiusM = Math.max(w, h, d) / 2;
    const side = projectPoint(this.matrix, [base[0] + radiusM * k, base[1], base[2]], canvas.clientWidth, canvas.clientHeight);
    const up = projectPoint(this.matrix, [base[0], base[1], base[2] + radiusM * k], canvas.clientWidth, canvas.clientHeight);
    const radiusPx = Math.max(
      side ? Math.hypot(side.x - center.x, side.y - center.y) : 0,
      up ? Math.hypot(up.x - center.x, up.y - center.y) : 0,
    );
    return { id, center, radiusPx };
  }
}
