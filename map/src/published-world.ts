import { addProtocol, type Map } from "maplibre-gl";

/**
 * The world published from NUDEL World Studio (public/world/world.json, written by the Studio's
 * Publish and deployed with the map): placed 3D objects and modules, and the map buildings they
 * replace. Nothing is loaded when no world was published.
 *
 * Replaced buildings are cut out of the vector tiles before MapLibre sees them, so they never
 * flash up. While world.json loads (briefly) building tiles wait for it; once it is known that
 * nothing is hidden, tiles load directly as before.
 */
const PROTOCOL = "nudel-world";
const TILE_HOST = "https://tiles.openfreemap.org/planet/";
const WAIT_MS = 2500;

type Mask = { id?: number; polygon: [number, number][][] };
type MaskTile = (data: ArrayBuffer, z: number, x: number, y: number, masks: readonly Mask[]) => ArrayBuffer;

/** Whether tile z/x/y (with a small margin) covers any of the boxes. */
function overHidden(z: number, x: number, y: number, boxes: [number, number, number, number][]) {
  const n = 2 ** z, margin = 0.1;
  const lng = (t: number) => t / n * 360 - 180;
  const lat = (t: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * t / n))) * 180 / Math.PI;
  const west = lng(x - margin), east = lng(x + 1 + margin), north = lat(y - margin), south = lat(y + 1 + margin);
  return boxes.some(([w, s, e, nn]) => w <= east && e >= west && s <= north && nn >= south);
}

export function installPublishedWorld(map: Map) {
  const base = `${import.meta.env.BASE_URL}world/`;
  // Without a published world the site answers with its index page: not JSON, so null.
  const loaded: Promise<unknown> = fetch(`${base}world.json`, { cache: "no-cache" })
    .then(response => (response.ok ? response.json() : null))
    .catch(() => null);
  const settled = Promise.race([loaded, new Promise<null>(resolve => setTimeout(resolve, WAIT_MS, null))]);

  let mode: "waiting" | "masked" | "direct" = "waiting";
  let masks: Mask[] = [];
  /** Lng/lat boxes of the hidden buildings: only tiles over one of them are cut. */
  let boxes: [number, number, number, number][] = [];
  let maskTile: MaskTile | undefined;
  const masking = settled.then(async world => {
    if (!world) { mode = "direct"; return; }
    const { readPublishedWorld, masksOf } = await import("@nudel/studio/world/published");
    const parsed = readPublishedWorld(world);
    masks = parsed ? masksOf(parsed) : [];
    if (!masks.length) { mode = "direct"; return; }
    boxes = masks.map(({ polygon }) => {
      const xs = polygon[0].map(p => p[0]), ys = polygon[0].map(p => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    });
    maskTile = (await import("@nudel/studio/world/tile-mask")).maskTile;
    mode = "masked";
  }).catch(() => { mode = "direct"; masks = []; });

  addProtocol(PROTOCOL, async (params, abort) => {
    const real = `https://${params.url.slice(PROTOCOL.length + 3)}`;
    const [response] = await Promise.all([fetch(real, { signal: abort.signal }), masking]);
    if (!response.ok) throw new Error(`Tile ${response.status}: ${real}`);
    const data = await response.arrayBuffer();
    const tile = real.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf/);
    return { data: maskTile && masks.length && tile ? maskTile(data, +tile[1], +tile[2], +tile[3], masks) : data };
  });
  // Every other tile loads directly in MapLibre's worker, as without a published world: the cut
  // runs on the page's own thread, so only the few tiles over a hidden building go through it.
  map.setTransformRequest((url, resourceType) => {
    if (mode === "direct" || resourceType !== "Tile" || !url.startsWith(TILE_HOST)) return undefined;
    const tile = url.match(/\/(\d+)\/(\d+)\/(\d+)\.pbf(\?|$)/);
    if (!tile) return undefined;
    if (mode === "masked" && !overHidden(+tile[1], +tile[2], +tile[3], boxes)) return undefined;
    return { url: `${PROTOCOL}://${url.slice("https://".length)}` };
  });

  // The objects themselves: the Studio's own drawing code, loaded only for a published world.
  void settled.then(async world => {
    if (!world) return;
    const { readPublishedWorld, mountPublishedWorld } = await import("@nudel/studio/world/player");
    const parsed = readPublishedWorld(world);
    if (parsed?.objects.length) mountPublishedWorld(map, parsed, base);
  }).catch(error => console.warn("[NUDEL world] could not show the published world", error));
}
