/** Categories from the World Studio concept (Asset Library section). */
export const CATEGORIES = ["buildings", "characters", "vehicles", "special", "effects", "environment"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  buildings: "Buildings",
  characters: "Characters",
  vehicles: "Vehicles",
  special: "Special Objects",
  effects: "Effects",
  environment: "Environment",
};

/** An uploaded 3D model. `id` is the SHA-256 of the file, so the same file is stored once. */
export interface AssetMeta {
  id: string;
  name: string;
  fileName: string;
  bytes: number;
  category: Category;
  triangles: number;
  /** Bounding box in metres at scale 1: [width (x), height (y), depth (z)]. */
  size: [number, number, number];
  animations: number;
  /** PNG data URL of a small preview, when one could be rendered. */
  thumbnail?: string;
  createdAt: string;
}

/** Settings of a built-in NUDEL module placement (see world/modules/registry.ts). */
import type { Schedule } from "./schedule";

export interface ModulePlacementSettings {
  atmosphere: "auto" | "night" | "golden" | "day";
  preset?: number;
  speed?: number;
  /** Custom route in metres from the object's position, before its rotation/scale: [x east, y up, z south]. */
  route?: [number, number, number][];
  /**
   * Walking modules: follow the city's streets (default on). Then `waypoints` are the admin's few
   * points and `route` is the street path through them, worked out by the Studio.
   */
  streets?: boolean;
  waypoints?: [number, number, number][];
  /** Flying modules: lift the route above the buildings under it (default on). */
  aboveBuildings?: boolean;
}

/** One placement of an asset on the map. Deleting it never deletes the asset. */
export interface PlacedObject {
  id: string;
  assetId: string;
  name: string;
  lng: number;
  lat: number;
  /** Metres above the ground. */
  altitude: number;
  /** Degrees clockwise from north, 0–360. */
  heading: number;
  /** Degrees, -180–180. */
  pitch: number;
  roll: number;
  /** Uniform scale factor. */
  scale: number;
  /** Extra per-axis stretch [width x, height y, depth z]; [1, 1, 1] keeps proportions. */
  stretch?: [number, number, number];
  visible: boolean;
  /**
   * Locked: part of the map now. It cannot be dragged, turned or resized, and clicks on it go to
   * the map; it stays selectable from the Objects list to unlock it.
   */
  locked?: boolean;
  /** When it is in the city (on/off, daily hours). Absent: always. */
  schedule?: Schedule;
  /** Present only for built-in NUDEL modules. */
  module?: ModulePlacementSettings;
}

export const LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  heavyBytes: 20 * 1024 * 1024,
  heavyTriangles: 300_000,
  minScale: 0.01,
  maxScale: 1000,
  minAltitude: -50,
  maxAltitude: 5000,
} as const;

export type FileCheck = { ok: true } | { ok: false; error: string };

const mb = (bytes: number) => new Intl.NumberFormat("mn-MN", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024);

export function checkModelFile(name: string, bytes: number): FileCheck {
  if (!/\.(glb|gltf)$/i.test(name)) {
    return { ok: false, error: `«${name}» нь 3D загвар биш байна. Blender зэргээс GLB (.glb) хэлбэрээр экспортлоод дахин оруулна уу.` };
  }
  if (bytes <= 0) return { ok: false, error: `«${name}» хоосон файл байна. Дахин экспортлоод оруулна уу.` };
  if (bytes > LIMITS.maxBytes) {
    return { ok: false, error: `«${name}» ${mb(bytes)} МБ байна. ${mb(LIMITS.maxBytes)} МБ-аас бага болгоно уу (Draco шахалт, жижиг texture).` };
  }
  return { ok: true };
}

export function weightWarnings({ bytes, triangles }: Pick<AssetMeta, "bytes" | "triangles">): string[] {
  const warnings: string[] = [];
  if (bytes > LIMITS.heavyBytes) warnings.push(`${mb(bytes)} МБ — утсан дээр удаан ачаалагдана.`);
  if (triangles > LIMITS.heavyTriangles) {
    warnings.push(`${new Intl.NumberFormat("mn-MN").format(triangles)} гурвалжин — утсан дээр гацаж болно.`);
  }
  return warnings;
}

export function displayName(fileName: string): string {
  const name = fileName.replace(/\.(glb|gltf)$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return name || "Загвар";
}

export function uniqueName(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);
/** Wrap to [0, 360). */
const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
/** Wrap to [-180, 180). */
const wrap180 = (deg: number) => wrap360(deg + 180) - 180;
const tidy = (v: number) => Math.round(v * 1e6) / 1e6;

export function normalizeObject(o: PlacedObject): PlacedObject {
  return {
    ...o,
    name: o.name.trim() || "Объект",
    lng: tidy(wrap180(finite(o.lng, 0))),
    lat: tidy(clamp(finite(o.lat, 0), -85, 85)),
    altitude: tidy(clamp(finite(o.altitude, 0), LIMITS.minAltitude, LIMITS.maxAltitude)),
    heading: tidy(wrap360(finite(o.heading, 0))),
    pitch: tidy(wrap180(finite(o.pitch, 0))),
    roll: tidy(wrap180(finite(o.roll, 0))),
    scale: tidy(clamp(finite(o.scale, 1), LIMITS.minScale, LIMITS.maxScale)),
    stretch: (o.stretch ?? [1, 1, 1]).map((v) => tidy(clamp(finite(v, 1), 0.05, 20))) as [number, number, number],
  };
}

/** Size in metres of a placement whose asset measures `base` at scale 1. */
export function placedSize(base: readonly number[], o: Pick<PlacedObject, "scale" | "stretch">): [number, number, number] {
  const s = o.stretch ?? [1, 1, 1];
  return [base[0] * o.scale * s[0], base[1] * o.scale * s[1], base[2] * o.scale * s[2]];
}

/**
 * The scale/stretch that gives `axis` the length `metres`. Locked: everything grows together (scale);
 * unlocked: only that axis stretches.
 */
export function resizeTo(
  base: readonly number[], o: Pick<PlacedObject, "scale" | "stretch">, axis: 0 | 1 | 2, metres: number, locked: boolean,
): Pick<PlacedObject, "scale" | "stretch"> {
  const stretch = [...(o.stretch ?? [1, 1, 1])] as [number, number, number];
  if (!(metres > 0) || !(base[axis] > 0)) return { scale: o.scale, stretch };
  if (locked) return { scale: metres / (base[axis] * stretch[axis]), stretch };
  stretch[axis] = metres / (base[axis] * o.scale);
  return { scale: o.scale, stretch };
}

/** Longitude/latitude after moving `east` and `north` metres (small distances). */
export function offsetMetres(lng: number, lat: number, east: number, north: number): { lng: number; lat: number } {
  const metresPerDegLat = 111_320;
  const metresPerDegLng = metresPerDegLat * Math.cos((lat * Math.PI) / 180);
  return { lng: lng + east / metresPerDegLng, lat: lat + north / metresPerDegLat };
}

/**
 * Object-local metres [x east, z south] (before rotation and scale) → longitude/latitude,
 * matching how the map draws the object (heading turns clockwise, scale × stretch).
 */
export function localToLngLat(o: Pick<PlacedObject, "lng" | "lat" | "heading" | "scale" | "stretch">, x: number, z: number): { lng: number; lat: number } {
  const st = o.stretch ?? [1, 1, 1];
  const sx = x * o.scale * st[0];
  const sz = z * o.scale * st[2];
  const t = (-o.heading * Math.PI) / 180;
  const east = sx * Math.cos(t) + sz * Math.sin(t);
  const south = -sx * Math.sin(t) + sz * Math.cos(t);
  return offsetMetres(o.lng, o.lat, east, -south);
}

/** Inverse of localToLngLat. */
export function lngLatToLocal(o: Pick<PlacedObject, "lng" | "lat" | "heading" | "scale" | "stretch">, lng: number, lat: number): [number, number] {
  const st = o.stretch ?? [1, 1, 1];
  const metresPerDegLat = 111_320;
  const east = (lng - o.lng) * metresPerDegLat * Math.cos((o.lat * Math.PI) / 180);
  const south = -(lat - o.lat) * metresPerDegLat;
  const t = (-o.heading * Math.PI) / 180;
  const x = east * Math.cos(t) - south * Math.sin(t);
  const z = east * Math.sin(t) + south * Math.cos(t);
  return [x / (o.scale * st[0]), z / (o.scale * st[2])];
}

/**
 * Where a new point belongs: the index to insert at so the route grows least.
 * Closed routes may insert between the last and first point; `keepLast` never inserts after the last.
 */
export function insertionIndex(points: readonly [number, number, number][], x: number, z: number, closed: boolean, keepLast = false): number {
  if (points.length < 2) return points.length;
  const segs = closed ? points.length : points.length - 1;
  let best = points.length;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let i = 0; i < segs; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cost = Math.hypot(x - a[0], z - a[2]) + Math.hypot(x - b[0], z - b[2]) - Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (cost < bestCost) { bestCost = cost; best = i + 1; }
  }
  if (!closed && !keepLast) {
    // Appending after the end of an open route may be cheaper than any insertion.
    const last = points[points.length - 1];
    if (Math.hypot(x - last[0], z - last[2]) < bestCost) best = points.length;
  }
  return best;
}
