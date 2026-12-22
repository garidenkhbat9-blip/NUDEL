import { Box3, Group, Vector3, type Object3D } from "three";
import type { AtmosphereMode, SceneModuleInstance } from "./vendor/types/modules";
import { mergeStaticMeshes } from "./static-merge";
import type { Category } from "../objects/model";

/**
 * The 17 Three.js scenes from models-source, used unchanged (vendor/), wrapped so the Studio
 * can place, light and animate them like any other object. Sound is muted at load.
 */

export type AtmosphereChoice = "auto" | AtmosphereMode;
export const ATMOSPHERE_LABEL: Record<AtmosphereChoice, string> = {
  auto: "Газрын зургийг дагах", night: "Шөнө", golden: "Алтан цаг", day: "Өдөр",
};

export type RoutePoint = [number, number, number];

export interface ModuleSettings {
  /** See ModulePlacementSettings.route. */
  route?: RoutePoint[];
  atmosphere: AtmosphereChoice;
  /** Supercar paint preset index. */
  preset?: number;
  /** Traffic / mecha speed multiplier where the module offers one. */
  speed?: number;
  /** See ModulePlacementSettings: street following, the admin's points, flying above buildings. */
  streets?: boolean;
  waypoints?: RoutePoint[];
  aboveBuildings?: boolean;
}

export interface ModuleCreateContext { maxAnisotropy: number; settings: ModuleSettings }

/** A live module, re-pivoted so its footprint's bottom-centre sits at the origin. */
export interface ModuleRuntime {
  root: Object3D;
  /** The moving body (robot, ship, cabin) for hit tests, when it moves around. */
  hit?: Object3D;
  /** Footprint [w, h, d] in metres (scene units) from the module's own hit box. */
  size: [number, number, number];
  update(dt: number, elapsed: number): void;
  setAtmosphere?(mode: AtmosphereMode): void;
  setPhaseTime?(seconds: number): void;
  /** Length of one show (arrive, act, leave) for modules that play one; schedules time it. */
  cycleSeconds?: number;
  triggerAction?(): void;
  setSpeed?(speed: number): void;
  dispose(): void;
}

export interface ModuleDef {
  id: string;
  name: string;
  category: Category;
  description: string;
  /** Label for triggerAction, when the module has one. */
  actionLabel?: string;
  phaseSeconds?: number;
  /** Plays a show that ends with it leaving (the UFO): its schedule sets show times. */
  show?: boolean;
  speed?: { label: string; min: number; max: number; step: number; default: number };
  presets?: string[];
  /** Present when the admin may draw the module's path on the map. */
  route?: RouteSpec;
  create(ctx: ModuleCreateContext): Promise<ModuleRuntime>;
}

export interface RouteSpec {
  /** loop: closed ground path; flight: approach points then the hover point (last); stations: closed cable loop. */
  kind: "loop" | "flight" | "stations";
  /** Fewest points that make a working route. */
  min: number;
  /** Whether each point's height is meaningful (flight altitude, cable height). */
  heights: boolean;
  /** What to tell the admin when there are too few points. */
  tooFew: string;
  pointLabel(index: number, count: number): string;
  /** The module's original route, centred on the object's position. */
  defaults(): Promise<RoutePoint[]>;
}

export const MODULE_PREFIX = "module:";
export const isModuleAsset = (assetId: string) => assetId.startsWith(MODULE_PREFIX);

let muted: Promise<void> | undefined;
/** Mutes the modules' procedural sound engine before anything can play (owner asked for no sound). */
function muteSound(): Promise<void> {
  muted ??= import("./vendor/three/audio").then(({ soundFX }) => soundFX.setMuted(true));
  return muted;
}

const box = new Box3();
const centre = new Vector3();

/** Wraps a SceneModuleInstance-like object: root → pivot (re-centres) → module group (untouched). */
function wrap(
  group: Object3D,
  footprint: Object3D | RoutePoint[],
  hooks: Omit<ModuleRuntime, "root" | "size">,
): ModuleRuntime {
  const root = new Group();
  const pivot = new Group();
  root.add(pivot);
  pivot.add(group);
  root.updateMatrixWorld(true);
  if (Array.isArray(footprint)) {
    // A route module: its coordinates already are Studio's, so no re-centring; outline the route.
    box.makeEmpty();
    for (const [x, y, z] of footprint) box.expandByPoint(new Vector3(x, 0, z)).expandByPoint(new Vector3(x, y + 6, z));
  } else {
    box.setFromObject(footprint);
    if (box.isEmpty()) box.setFromObject(group);
    box.getCenter(centre);
    pivot.position.set(-centre.x, -box.min.y, -centre.z);
  }
  const size = box.getSize(new Vector3());
  root.traverse((o) => { o.frustumCulled = false; }); // the map's camera matrices are custom
  const r = (v: number) => Math.round(v * 100) / 100;
  return { root, size: [r(size.x), r(size.y), r(size.z)], ...hooks };
}

function fromScene(instance: SceneModuleInstance, speedHook?: "traffic" | "mecha", route?: RoutePoint[]): ModuleRuntime {
  return wrap(instance.group, route ?? instance.hitTarget, {
    hit: route ? instance.hitTarget : undefined,
    update: (dt, elapsed) => instance.update(dt, elapsed),
    setAtmosphere: instance.setAtmosphere,
    setPhaseTime: instance.setPhaseTime,
    cycleSeconds: instance.cycleSeconds,
    triggerAction: instance.triggerAction,
    setSpeed: speedHook === "traffic" ? instance.setTrafficSpeed : speedHook === "mecha" ? instance.setMechaSpeed : undefined,
    dispose: () => instance.dispose(),
  });
}

const scene = (
  id: string, name: string, category: Category, description: string,
  load: (ctx: ModuleCreateContext & { route?: RoutePoint[] }) => Promise<SceneModuleInstance>,
  extra: Partial<Pick<ModuleDef, "actionLabel" | "phaseSeconds" | "speed" | "route" | "show">> & { speedHook?: "traffic" | "mecha" } = {},
): ModuleDef => ({
  id, name, category, description, ...extra,
  async create(ctx) {
    await muteSound();
    const spec = extra.route;
    // A route with too few points cannot work; fall back to the original one.
    const custom = ctx.settings.route && spec && ctx.settings.route.length >= spec.min ? ctx.settings.route : undefined;
    const route = spec ? custom ?? (await spec.defaults()) : undefined;
    const instance = await load({ ...ctx, route });
    // A still landmark (no route): merge its unmoving parts so it costs few draw calls.
    if (!spec) {
      let clock = 0;
      instance.triggerAction?.();
      mergeStaticMeshes(instance.group, (dt) => { clock += dt; instance.update(dt, clock); });
    }
    const runtime = fromScene(instance, extra.speedHook, route);
    if (extra.speedHook && ctx.settings.speed !== undefined) runtime.setSpeed?.(ctx.settings.speed);
    return runtime;
  },
});

const imaginative = () => import("./vendor/three/modules/imaginativeModules");

/** Shift points so `anchor` (x, z) sits at the origin: the object's position on the map. */
const centred = (points: RoutePoint[], anchor: [number, number]): RoutePoint[] =>
  points.map(([x, y, z]) => [round2(x - anchor[0]), y, round2(z - anchor[1])]);
const round2 = (v: number) => Math.round(v * 100) / 100;
const centroid = (points: RoutePoint[]): [number, number] =>
  [points.reduce((a, p) => a + p[0], 0) / points.length, points.reduce((a, p) => a + p[2], 0) / points.length];

const MECHA_ROUTE: RouteSpec = {
  kind: "loop", min: 3, heights: false,
  tooFew: "Робот алхах тойрог үүсэхэд дор хаяж 3 цэг хэрэгтэй.",
  pointLabel: (i) => (i === 0 ? "Эхлэх цэг" : `Цэг ${i + 1}`),
  defaults: async () => {
    const { DEFAULT_MECHA_PATROL } = await imaginative();
    return centred(DEFAULT_MECHA_PATROL, centroid(DEFAULT_MECHA_PATROL));
  },
};
const UFO_ROUTE: RouteSpec = {
  kind: "flight", min: 2, heights: true,
  tooFew: "Хөлөг нисэхэд дор хаяж 2 цэг хэрэгтэй: эхлэх цэг ба зогсож хөвөх цэг.",
  pointLabel: (i, n) => (i === n - 1 ? "Зогсож хөвөх цэг (төгсгөл)" : i === 0 ? "Эхлэх цэг" : `Дамжих цэг ${i}`),
  defaults: async () => {
    const { DEFAULT_UFO_ROUTE } = await imaginative();
    const all = [...DEFAULT_UFO_ROUTE.approach, DEFAULT_UFO_ROUTE.hover];
    return centred(all, [DEFAULT_UFO_ROUTE.hover[0], DEFAULT_UFO_ROUTE.hover[2]]);
  },
};
const TRAM_ROUTE: RouteSpec = {
  kind: "stations", min: 3, heights: true,
  tooFew: "Трамвайн тойрог үүсэхэд дор хаяж 3 буудал хэрэгтэй.",
  pointLabel: (i) => `Буудал ${i + 1}`,
  defaults: async () => {
    const { DEFAULT_TRAM_STATIONS } = await import("./vendor/three/modules/skyModules");
    return centred(DEFAULT_TRAM_STATIONS, centroid(DEFAULT_TRAM_STATIONS));
  },
};
const landmarks = () => import("./vendor/three/modules/landmarkModules");
const sky = () => import("./vendor/three/modules/skyModules");
const ground = () => import("./vendor/three/modules/groundModules");

const SUPERCAR_LABELS = [
  "Arancio Orange", "Electric Cyan", "Rosso Corsa", "Stealth Carbon Amber",
  "Giallo Yellow", "Pearl White & Cobalt", "Emerald Gold", "Ultraviolet",
];

export const MODULES: ModuleDef[] = [
  scene("walking-mecha", "Төмөр Баатар — Алхагч Аварга Робот", "characters", "Алхаж, эргэлддэг аварга робот.",
    async (c) => (await imaginative()).createWalkingMecha(c.maxAnisotropy, false, c.route),
    { route: MECHA_ROUTE, actionLabel: "Үйлдэл эхлүүлэх", speed: { label: "Алхах хурд", min: 0, max: 3, step: 0.1, default: 1 }, speedHook: "mecha" }),
  scene("alien-ufo", "Харь Гаригийн Хөлөг — Гэрлийн Үсрэлт", "vehicles", "Нисэж ирээд скан туяа тусгаж, портал нээн гэрлийн хурдаар үсэрдэг хөлөг (18 сек цикл).",
    async (c) => {
      const route = c.route!;
      return (await imaginative()).createAlienUfo(false, { approach: route.slice(0, -1), hover: route[route.length - 1] });
    },
    { route: UFO_ROUTE, actionLabel: "Портал үсрэлт", phaseSeconds: 18, show: true }),
  scene("zaisan-memorial", "Зайсан — Огторгуйн Астролаб ба Гэрэлт Хүрхрээ", "buildings", "Зайсангийн дурсгал, астролаб ба гэрэлт хүрхрээ.",
    async (c) => (await landmarks()).createZaisanMemorial(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("sukhbaatar-statue", "Сүхбаатарын Хөшөө — Монгол Өвийн Цогцолбор", "buildings", "Сүхбаатарын хөшөө ба өвийн цогцолбор.",
    async (c) => (await landmarks()).createSukhbaatarStatue(c.maxAnisotropy), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("state-palace", "Соёлын Төв — Луврын Пирамид ба Урлагийн Музей", "buildings", "Шилэн пирамидтай соёлын төв.",
    async (c) => (await landmarks()).createStatePalace(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("blue-sky-tower", "Blue Sky × Avengers — Ирээдүйн Шилэн Цамхаг", "buildings", "Ирээдүйн шилэн цамхаг.",
    async (c) => (await landmarks()).createBlueSkyTower(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("shangri-la-centre", "Шангри-Ла Төв — 3 Цамхагт Цогцолбор", "buildings", "Гурван цамхагт цогцолбор.",
    async (c) => (await import("./vendor/three/modules/shangriLaCentre")).createShangriLaCentre(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("new-mongol-kosen", "Шинэ Монгол Коосэн (NMCT)", "buildings", "Шинэ Монгол Коосэн сургуулийн хотхон.",
    async (c) => (await import("./vendor/three/modules/newMongolKosen")).createNewMongolKosen(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("sky-gers", "Тэнгэрийн Эко-Гэрүүд", "special", "Тэнгэрт хөвөх эко гэрүүд.",
    async (c) => (await sky()).createSkyFloatingGers(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("aerial-tram", "Хөх Тэнгэрийн Агаарын Трамвай", "vehicles", "Агаарын трамвайн шугам ба кабинууд.",
    async (c) => (await sky()).createAerialSkyTram(false, c.route), { route: TRAM_ROUTE, actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("holo-compass", "Оддын Луужин ба Морин Хуур", "special", "Голограмм луужин ба морин хуур.",
    async (c) => (await sky()).createHoloCompassMorinKhuur(c.maxAnisotropy), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("gerel-gudamj", "Хээтэй Гэрэлт Гудамж", "special", "Монгол хээтэй гэрэлт нуман хаалганы гудамж.",
    async (c) => (await ground()).createGerelGudamjArch(c.maxAnisotropy), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("kinetic-boulevard", "Энхтайвны Кинетик Зам ба Суперкарууд", "environment", "Суперкарууд хөдөлдөг кинетик зам.",
    async () => (await ground()).createKineticBoulevard(false),
    { actionLabel: "Үйлдэл эхлүүлэх", speed: { label: "Хөдөлгөөний хурд", min: 0, max: 3, step: 0.1, default: 1 }, speedHook: "traffic" }),
  scene("river-bridge", "Туулын Дүүжин Гүүр", "buildings", "Голын дээгүүрх гэрэлт дүүжин гүүр.",
    async (c) => (await ground()).createGlowingRiverBridge(c.maxAnisotropy, false), { actionLabel: "Үйлдэл эхлүүлэх" }),
  scene("deer-trail", "Богд Ханы Гэрлэн Буга ба Ойн Жим", "environment", "Гэрлэн буга ба ойн жим.",
    async () => (await ground()).createGlowingDeerTrail(), { actionLabel: "Үйлдэл эхлүүлэх" }),
  {
    id: "supercar", name: "Суперкар", category: "vehicles", description: "Гурван хэлбэр, найман өнгөний хувилбартай суперкар.",
    presets: SUPERCAR_LABELS,
    async create(ctx) {
      const { createSupercar, SUPERCAR_PRESETS } = await import("./vendor/three/modules/supercarFactory");
      const preset = SUPERCAR_PRESETS[ctx.settings.preset ?? 0] ?? SUPERCAR_PRESETS[0];
      const car = createSupercar({ ...preset, initialLightIntensity: 0 });
      const lights: Record<AtmosphereMode, number> = { day: 0, golden: 0.55, night: 1 };
      return wrap(car.group, car.group, {
        update: () => {},
        setAtmosphere: (mode) => car.setLightIntensity(lights[mode]),
        dispose: () => car.group.traverse((o) => (o as { geometry?: { dispose(): void } }).geometry?.dispose()),
      });
    },
  },
  {
    id: "custom-pin", name: "Газрын Зургийн Гэрэгэ Тэмдэглэгээ", category: "special", description: "Гууль ба гэрэлт чулуун гэрэгэ маркер.",
    async create() {
      const { createCustomPinMarker } = await import("./vendor/three/modules/customPin");
      const pin = createCustomPinMarker("studio-pin", [0, 0, 0]);
      return wrap(pin.group, pin.group, { update: (_dt, elapsed) => pin.update(elapsed), dispose: () => pin.dispose() });
    },
  },
];

export const moduleById = (assetId: string): ModuleDef | undefined =>
  MODULES.find((m) => MODULE_PREFIX + m.id === assetId);

export const defaultModuleSettings = (def: ModuleDef): ModuleSettings => ({
  atmosphere: "auto",
  ...(def.presets ? { preset: 0 } : {}),
  ...(def.speed ? { speed: def.speed.default } : {}),
});
