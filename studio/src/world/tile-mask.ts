import { PbfReader } from "pbf";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { fromVectorTileJs } from "@maplibre/vt-pbf";
import type { Polygon } from "./building-pick";

/**
 * Removes hidden NUDEL buildings from the map data itself.
 *
 * OpenFreeMap merges neighbouring same-height buildings into one feature, and merges them again
 * differently at each zoom, so hiding by feature id (or redrawing the rest of a group) let a
 * hidden building flash back while tiles loaded. Instead every building tile passes through here:
 * the hidden footprints are cut out of the "building" layer before MapLibre sees the tile, at every
 * zoom and after every reload. Tiles without a hidden building pass through untouched.
 */
export const MASK_PROTOCOL = "studio-tiles";
const TILE_HOST = "https://tiles.openfreemap.org/planet/";

type P = { x: number; y: number };
type LngLat = [number, number];

/** A hidden building piece: only polygons of the same map feature id are cut (when id is known). */
export interface Mask { id?: number; polygon: Polygon }

let footprints: Mask[] = [];
/** Lng/lat boxes of the hidden footprints: only tiles over one of them go through the mask. */
let boxes: [number, number, number, number][] = [];
let known = false;
// Tiles wait (briefly) for the saved draft's hidden buildings, so none flashes up on a reload.
let markReady: () => void = () => {};
const ready = new Promise<void>((resolve) => { markReady = resolve; });
const READY_TIMEOUT_MS = 4000;

/** The footprints to cut out from now on (lng/lat polygons, each with its map feature id). */
export function setMaskFootprints(next: readonly Mask[]): void {
  markReady();
  footprints = next.filter((m) => m.polygon?.[0]?.length >= 3)
    .map((m) => ({ id: m.id, polygon: m.polygon.map((ring) => ring.map(([x, y]) => [x, y] as LngLat)) }));
  boxes = footprints.map(({ polygon }) => {
    const xs = polygon[0].map((p) => p[0]); const ys = polygon[0].map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  });
  known = true;
}

/** Whether tile z/x/y (with a small margin) covers any hidden footprint. */
function overHidden(z: number, x: number, y: number): boolean {
  const n = 2 ** z; const margin = 0.1;
  const lng = (t: number) => (t / n) * 360 - 180;
  const lat = (t: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * t) / n))) * 180) / Math.PI;
  const west = lng(x - margin); const east = lng(x + 1 + margin);
  const north = lat(y - margin); const south = lat(y + 1 + margin);
  return boxes.some(([w, s2, e, nn]) => w <= east && e >= west && s2 <= north && nn >= south);
}

/** transformRequest hook: sends OpenFreeMap vector tiles through the mask. */
export function maskTileRequest(url: string, resourceType?: string): { url: string } | undefined {
  if (resourceType === "Tile" && url.startsWith(TILE_HOST) && /\.pbf(\?|$)/.test(url)) {
    // Once the hidden buildings are known, only the few tiles over one of them take the (slower,
    // page-thread) masked path; every other tile loads straight in MapLibre's worker.
    const tile = url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf/);
    if (known && tile && !overHidden(Number(tile[1]), Number(tile[2]), Number(tile[3]))) {
      return { url: url.replace(/[?&]studio-mask=\d+$/, "") };
    }
    return { url: `${MASK_PROTOCOL}://${url.slice("https://".length)}` };
  }
  return undefined;
}

/** addProtocol handler: fetches the real tile and cuts hidden buildings out of it. */
export async function loadMaskedTile(params: { url: string }, abort: AbortController): Promise<{ data: ArrayBuffer }> {
  // The mask version (see maskedTilesUrl) only renames the tile for MapLibre; the data is the same.
  const real = `https://${params.url.slice(`${MASK_PROTOCOL}://`.length)}`.replace(/[?&]studio-mask=\d+$/, "");
  const [response] = await Promise.all([
    fetch(real, { signal: abort.signal }),
    Promise.race([ready, new Promise((r) => setTimeout(r, READY_TIMEOUT_MS))]),
  ]);
  if (!response.ok) throw new Error(`Tile ${response.status}: ${real}`);
  const data = await response.arrayBuffer();
  const m = real.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf/);
  if (!m) return { data };
  return { data: maskTile(data, Number(m[1]), Number(m[2]), Number(m[3]), footprints) };
}

/** Lng/lat → tile coordinates of tile z/x/y with the given extent. */
export function toTile([lng, lat]: LngLat, z: number, x: number, y: number, extent: number): P {
  const n = 2 ** z;
  const mx = (lng + 180) / 360;
  const s = Math.sin((lat * Math.PI) / 180);
  const my = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return { x: (mx * n - x) * extent, y: (my * n - y) * extent };
}

let version = 0;
/**
 * The tile URL template with a new mask version. Giving MapLibre new tile URLs after a building is
 * hidden or shown makes it drop every copy of the old tiles, including the zoom 15+ tiles it cuts
 * from the zoom 14 data and keeps in its worker, so no old building can come back while zooming.
 */
export function maskedTilesUrl(template: string): string {
  return `${template.replace(/[?&]studio-mask=\d+$/, "")}?studio-mask=${++version}`;
}

/** The z/x/y tiles (at the given zooms) a footprint touches, to refresh after a change. */
export function tilesOf(footprint: Polygon, zooms: readonly number[]): { z: number; x: number; y: number }[] {
  const out: { z: number; x: number; y: number }[] = [];
  for (const z of zooms) {
    const pts = footprint[0].map((p) => toTile(p, z, 0, 0, 1));
    const xs = pts.map((p) => Math.floor(p.x)); const ys = pts.map((p) => Math.floor(p.y));
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push({ z, x, y });
    }
  }
  return out;
}

const area = (ring: P[]) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j].x + ring[i].x) * (ring[j].y - ring[i].y);
  return Math.abs(a / 2);
};
const centre = (ring: P[]): P => {
  const n = ring.length > 1 && ring[0].x === ring.at(-1)!.x && ring[0].y === ring.at(-1)!.y ? ring.length - 1 : ring.length;
  let x = 0; let y = 0;
  for (let i = 0; i < n; i++) { x += ring[i].x; y += ring[i].y; }
  return { x: x / n, y: y / n };
};
const inside = (p: P, ring: P[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

/**
 * True when a tile polygon is (a piece of) the hidden building: it shares at least three corners
 * with one of its pieces (the same building, cut differently at a tile edge), or, for a polygon of
 * similar size, their centres fall inside each other. A much larger polygon (a whole block merged
 * together at a low zoom) is kept, so no neighbours vanish.
 */
export function isHidden(outer: P[], footprint: P[]): boolean {
  if (outer.length < 3 || footprint.length < 3) return false;
  // Count distinct corners (a closed ring repeats its first point at the end).
  const corners = outer.length > 1 && outer[0].x === outer.at(-1)!.x && outer[0].y === outer.at(-1)!.y ? outer.slice(0, -1) : outer;
  let shared = 0;
  for (const p of corners) if (footprint.some((q) => Math.abs(p.x - q.x) <= 2 && Math.abs(p.y - q.y) <= 2)) shared++;
  if (shared >= 3) return true;
  // Overlap by centres only for a polygon of similar size: never a whole merged block.
  const a = area(outer); const f = area(footprint);
  if (!(f > 0) || a > f * 4) return false;
  return inside(centre(outer), footprint) || inside(centre(footprint), outer);
}

/** Cuts the footprints out of the tile's "building" layer; returns the tile unchanged when none apply. */
export function maskTile(data: ArrayBuffer, z: number, x: number, y: number, masks: readonly Mask[]): ArrayBuffer {
  if (!masks.length) return data;
  const tile = new VectorTile(new PbfReader(new Uint8Array(data)));
  const layer = tile.layers.building;
  if (!layer) return data;
  const extent = layer.extent;
  const margin = extent / 8;
  const local = masks.map((m) => ({ id: m.id, ring: m.polygon[0].map((p) => toTile(p, z, x, y, extent)) }))
    .filter(({ ring }) => ring.some((p) => p.x > -margin && p.x < extent + margin && p.y > -margin && p.y < extent + margin));
  if (!local.length) return data;

  let changed = false;
  const features: ReturnType<typeof layer.feature>[] = [];
  const geometries: P[][][] = [];
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    const geometry = feature.loadGeometry();
    if (feature.type !== 3) { features.push(feature); geometries.push(geometry); continue; }
    const polygons = classifyRings(geometry);
    // Only the hidden building's own feature: a tower standing on a hidden podium stays.
    const own = local.filter((m) => m.id === undefined || m.id === feature.id);
    if (!own.length) { features.push(feature); geometries.push(geometry); continue; }
    const keep = polygons.filter((poly) => !own.some((m) => isHidden(poly[0], m.ring)));
    if (keep.length !== polygons.length) changed = true;
    if (!keep.length) continue;
    features.push(feature);
    geometries.push(keep.flat());
  }
  if (!changed) return data;

  const building = {
    version: layer.version, name: layer.name, extent, length: features.length,
    feature: (i: number) => {
      const f = features[i];
      return { type: f.type, properties: f.properties, id: f.id, extent, loadGeometry: () => geometries[i] };
    },
  };
  const layers: Record<string, unknown> = {};
  for (const name of Object.keys(tile.layers)) layers[name] = name === "building" ? building : tile.layers[name];
  const out = fromVectorTileJs({ layers } as Parameters<typeof fromVectorTileJs>[0]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}
