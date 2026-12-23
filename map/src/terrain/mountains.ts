import { addProtocol, type Map } from "maplibre-gl";
import { REGION } from "./dem";

/**
 * 3D mountains around Ulaanbaatar (Bogd Khan, Zaisan, Chingeltei…), from heights above the
 * city's valley (dem.ts): MapLibre's own terrain, so streets, routes, trees and the GPS pin follow
 * the slopes, with soft shading and a height tint (snow-capped in winter) for Day and Night.
 * The city itself stays flat, exactly as before, and at street level the terrain pass is only on
 * where the view holds a slope, so the flat city costs nothing extra. Riders can switch it off in
 * the layers panel. Where the browser cannot make the tiles off the page's thread (no
 * OffscreenCanvas), the map simply stays flat.
 */
const PROTOCOL = "nudel-dem";
const TERRAIN_SOURCE = "nudel-dem";
const SHADE_SOURCE = "nudel-dem-shade";
const RELIEF_LAYER = "nudel-mountain-tint";
const SHADE_LAYER = "nudel-mountain-shade";
const ATTRIBUTION = "Elevation: <a href=\"https://registry.opendata.aws/terrain-tiles/\" target=\"_blank\">Terrain Tiles</a> (SRTM, Mapzen)";

export const mountainsSupported = () => typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";

let worker: Worker | undefined;
let nextId = 0;
type Made = { data: ArrayBuffer; peaks: number[] };
const pending = new globalThis.Map<number, { resolve: (made: Made) => void; reject: (error: Error) => void }>();
const tiles = new globalThis.Map<string, Promise<Made>>();

function demTile(z: number, x: number, y: number): Promise<Made> {
  const key = `${z}/${x}/${y}`;
  // Terrain and shading ask for the same tile: make it once (each gets its own copy).
  let made = tiles.get(key);
  if (!made) {
    worker ??= Object.assign(new Worker(new URL("./dem-worker.ts", import.meta.url), { type: "module" }), {
      onmessage: (event: MessageEvent<{ id: number; data?: ArrayBuffer; peaks?: number[]; error?: string }>) => {
        const job = pending.get(event.data.id);
        pending.delete(event.data.id);
        if (event.data.data) job?.resolve({ data: event.data.data, peaks: event.data.peaks ?? [] });
        else job?.reject(new Error(event.data.error));
      },
    });
    const id = nextId++;
    made = new Promise<Made>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker!.postMessage({ id, z, x, y });
    });
    tiles.set(key, made);
    made.catch(() => tiles.delete(key));
    if (tiles.size > 256) tiles.delete(tiles.keys().next().value!);
  }
  return made;
}

/** Whether anything in the view rises above the valley floor (by the tiles' peak grids). */
const RELIEF_M = 3;
async function reliefIn(map: Map): Promise<boolean> {
  const bounds = map.getBounds();
  const west = Math.max(bounds.getWest(), REGION[0]), east = Math.min(bounds.getEast(), REGION[2]);
  const south = Math.max(bounds.getSouth(), REGION[1]), north = Math.min(bounds.getNorth(), REGION[3]);
  if (west >= east || south >= north) return false;
  const z = source.maxzoom, n = 2 ** z;
  const tx = (lng: number) => (lng + 180) / 360 * n;
  const ty = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2 * n;
  const [x0, x1, y0, y1] = [tx(west), tx(east), ty(north), ty(south)];
  if ((Math.floor(x1) - Math.floor(x0) + 1) * (Math.floor(y1) - Math.floor(y0) + 1) > 6) return true; // a wide view: mountains matter
  for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) {
    const { peaks } = await demTile(z, x, y);
    const grid = Math.sqrt(peaks.length);
    for (let row = 0; row < grid; row++) for (let col = 0; col < grid; col++) {
      const [cx0, cx1, cy0, cy1] = [x + col / grid, x + (col + 1) / grid, y + row / grid, y + (row + 1) / grid];
      if (cx1 < x0 || cx0 > x1 || cy1 < y0 || cy0 > y1) continue;
      if (peaks[row * grid + col] > RELIEF_M) return true;
    }
  }
  return false;
}

/**
 * Terrain only where it shows: in wide views, and close up only where the view holds a slope.
 * Street level in the flat city then draws exactly as it did before (no terrain pass at all).
 */
const CLOSE_ZOOM_ON = 14.5;
const CLOSE_ZOOM_OFF = 15;
const syncToken = new WeakMap<Map, number>();
async function syncTerrain(map: Map) {
  const token = (syncToken.get(map) ?? 0) + 1;
  syncToken.set(map, token);
  const on = map.getTerrain()?.source === TERRAIN_SOURCE;
  const zoom = map.getZoom();
  let want = zoom < (on ? CLOSE_ZOOM_OFF : CLOSE_ZOOM_ON);
  if (!want) want = await reliefIn(map).catch(() => false);
  if (syncToken.get(map) !== token || !mountainsEnabled() || !map.getSource(TERRAIN_SOURCE)) return;
  if (want && !on) map.setTerrain({ source: TERRAIN_SOURCE, exaggeration: 1 });
  else if (!want && on) map.setTerrain(null);
}
const watched = new WeakSet<Map>();

let registered = false;
function register() {
  if (registered) return;
  registered = true;
  addProtocol(PROTOCOL, async (params) => {
    const [z, x, y] = params.url.slice(PROTOCOL.length + 3).split("/").map(Number);
    return { data: (await demTile(z, x, y)).data.slice(0) };
  });
}

const source = {
  type: "raster-dem" as const,
  tiles: [`${PROTOCOL}://{z}/{x}/{y}`],
  tileSize: 256,
  encoding: "terrarium" as const,
  // 51 m a pixel at zoom 11: plenty for mountains, few tiles to make. Closer views reuse them.
  minzoom: 9,
  maxzoom: 11,
  bounds: REGION,
  attribution: ATTRIBUTION,
};

const winter = () => {
  const month = new Date().getUTCMonth(); // Nov–Mar: snow on the peaks, as in Ulaanbaatar
  return month >= 10 || month <= 2;
};

function tint(night: boolean): unknown[] {
  const snow = winter();
  // Heights above the valley: steppe foothills, sage slopes, bare rock, then (in winter) snow
  // on Bogd Khan's summits above ~2000 m. Night keeps the midnight palette, cooler and darker.
  const ramp = night
    ? [0, "rgba(11,18,32,0)", 40, "rgba(16,28,46,0.2)", 220, "rgba(20,38,60,0.42)", 520, "rgba(26,48,72,0.52)",
      ...(snow ? [600, "rgba(48,76,104,0.5)", 760, "rgba(78,112,142,0.52)", 900, "rgba(104,142,170,0.56)"] : [820, "rgba(34,60,86,0.58)"])]
    : [0, "rgba(214,204,176,0)", 40, "rgba(206,194,160,0.32)", 180, "rgba(176,180,146,0.44)", 420, "rgba(138,154,132,0.5)",
      560, "rgba(150,150,146,0.52)",
      ...(snow ? [660, "rgba(232,238,242,0.78)", 820, "rgba(250,252,255,0.92)"] : [820, "rgba(162,160,152,0.58)"])];
  return ["interpolate", ["linear"], ["elevation"], ...ramp];
}

/** Shading and tint for Day or Night (also called on every theme change). */
export function applyMountainTheme(map: Map, night: boolean) {
  if (map.getLayer(RELIEF_LAYER)) map.setPaintProperty(RELIEF_LAYER, "color-relief-color", tint(night) as never);
  if (!map.getLayer(SHADE_LAYER)) return;
  map.setPaintProperty(SHADE_LAYER, "hillshade-exaggeration", night ? 0.72 : 0.78);
  map.setPaintProperty(SHADE_LAYER, "hillshade-shadow-color", night ? "rgba(1,4,10,0.78)" : "rgba(30,48,70,0.62)");
  map.setPaintProperty(SHADE_LAYER, "hillshade-highlight-color", night ? "rgba(112,228,196,0.14)" : "rgba(255,250,236,0.3)");
  map.setPaintProperty(SHADE_LAYER, "hillshade-accent-color", night ? "rgba(11,18,32,0.6)" : "rgba(52,74,92,0.36)");
}

/**
 * Adds the mountains (again after a style swap: safe to call any time the style is loaded).
 * The shading goes under the streets and buildings, over the land and water.
 */
const settled = new WeakSet<Map>();
const waiting = new WeakSet<Map>();
const latestNight = new WeakMap<Map, boolean>();

const STORE = "nudel-mountains";
let defaultOn = true;
const choice = () => { try { return localStorage.getItem(STORE); } catch { return null; } };
/** The rider's choice from the layers panel; without one, the default published from the Studio. */
export function mountainsEnabled(): boolean {
  const own = choice();
  return own ? own !== "off" : defaultOn;
}

/** Sets what riders who never chose get; their own choice always wins. */
export function setMountainsDefault(map: Map | undefined, on: boolean, night: boolean) {
  const before = mountainsEnabled();
  defaultOn = on;
  if (map && mountainsEnabled() !== before) showMountains(map, on, night);
}

/** Switches the 3D mountains on or off and remembers it on this device. */
export function setMountainsEnabled(map: Map, on: boolean, night: boolean) {
  try { localStorage.setItem(STORE, on ? "on" : "off"); } catch { /* not remembered */ }
  showMountains(map, on, night);
}

function showMountains(map: Map, on: boolean, night: boolean) {
  if (on) { installMountains(map, night); return; }
  if (map.getTerrain()) map.setTerrain(null);
  for (const id of [SHADE_LAYER, RELIEF_LAYER]) if (map.getLayer(id)) map.removeLayer(id);
}

export function installMountains(map: Map, night: boolean) {
  if (!mountainsSupported() || !mountainsEnabled()) return;
  latestNight.set(map, night);
  // The city first: the mountains are added once the map has loaded and gone idle, so they never
  // delay the first view (their tiles come from farther away).
  if (!settled.has(map)) {
    if (!waiting.has(map)) {
      waiting.add(map);
      map.once("idle", () => { settled.add(map); installMountains(map, latestNight.get(map) ?? night); });
    }
    return;
  }
  register();
  if (!map.getSource(TERRAIN_SOURCE)) map.addSource(TERRAIN_SOURCE, source);
  if (!map.getSource(SHADE_SOURCE)) map.addSource(SHADE_SOURCE, source);
  const layers = map.getStyle().layers ?? [];
  const sourceLayer = (layer: (typeof layers)[number]) => ("source-layer" in layer ? layer["source-layer"] : undefined);
  // The tint lies under the land cover (forests keep their own green); the shading goes over
  // land and forest, under water, roads and everything standing.
  const firstOf = (match: (layer: (typeof layers)[number]) => boolean) =>
    layers.find(layer => !layer.id.startsWith("nudel-mountain") && match(layer))?.id;
  const standing = (layer: (typeof layers)[number]) =>
    ["symbol", "fill-extrusion", "custom"].includes(layer.type)
    || ["waterway", "water", "transportation", "aeroway", "building"].includes(String(sourceLayer(layer)));
  const tintBefore = firstOf(layer => ["landuse", "landcover"].includes(String(sourceLayer(layer))) || standing(layer));
  const shadeBefore = firstOf(standing);
  if (!map.getLayer(RELIEF_LAYER)) {
    map.addLayer({ id: RELIEF_LAYER, type: "color-relief", source: SHADE_SOURCE, paint: { "color-relief-opacity": 1 } } as never, tintBefore);
  }
  if (!map.getLayer(SHADE_LAYER)) {
    map.addLayer({ id: SHADE_LAYER, type: "hillshade", source: SHADE_SOURCE,
      paint: { "hillshade-illumination-direction": 315, "hillshade-illumination-anchor": "map", "hillshade-method": "combined" } } as never, shadeBefore);
  }
  if (!watched.has(map)) {
    watched.add(map);
    map.on("moveend", () => { void syncTerrain(map); });
  }
  void syncTerrain(map);
  applyMountainTheme(map, night);
}
