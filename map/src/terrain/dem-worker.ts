/// <reference lib="webworker" />
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { blur, decodeTerrarium, encodeTerrarium, relativeHeights } from "./dem";

/**
 * Makes the map's elevation tiles off the page's thread (see dem.ts): fetches the sea-level
 * heights (AWS Terrain Tiles, terrarium PNG) and the map's land use, keeps the city flat and
 * returns a terrarium PNG of heights above the valley. Finished tiles are kept on the device,
 * so the mountains are there at once from the second visit on.
 */
const ELEVATION = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const TILEJSON = "https://tiles.openfreemap.org/planet";
const CACHE = "nudel-dem-v1";
const BUILT_UP = new Set(["residential", "industrial", "commercial", "retail"]);
/** Built-up land is held flat this far beyond its edge, then blends into the hills. */
const HOLD_M = 220;
const BLEND_M = 260;

let landuseTemplate: Promise<string | null> | undefined;
const template = () => (landuseTemplate ??= fetch(TILEJSON)
  .then(r => (r.ok ? r.json() : null))
  .then(j => (j?.tiles?.[0] as string | undefined) ?? null)
  .catch(() => null));

async function cached(key: string): Promise<ArrayBuffer | null> {
  try {
    const hit = await (await caches.open(CACHE)).match(key);
    return hit ? await hit.arrayBuffer() : null;
  } catch { return null; }
}
async function keep(key: string, data: ArrayBuffer) {
  try { await (await caches.open(CACHE)).put(key, new Response(data, { headers: { "content-type": "image/png" } })); } catch { /* no storage: fetched again next time */ }
}

async function pixels(blob: Blob): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

/** 0..1 built-up land over tile z/x/y, from the map's own land use (zoom ≤ 10 tiles). */
async function builtUp(z: number, x: number, y: number): Promise<Float32Array | null> {
  const tpl = await template();
  if (!tpl) return null;
  const vz = Math.min(z, 10);
  const scale = 2 ** (z - vz);
  const vx = Math.floor(x / scale), vy = Math.floor(y / scale);
  const response = await fetch(tpl.replace("{z}", String(vz)).replace("{x}", String(vx)).replace("{y}", String(vy)));
  if (!response.ok) return null;
  const tile = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer())));
  const layer = tile.layers.landuse;
  const size = 256;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const metresPerPixel = (40075016 * Math.cos((47.9 * Math.PI) / 180)) / 2 ** z / size;
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  ctx.lineWidth = (2 * HOLD_M) / metresPerPixel;
  if (layer) {
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i);
      if (feature.type !== 3 || !BUILT_UP.has(String(feature.properties.class))) continue;
      const k = (scale * size) / layer.extent;
      const ox = (x - vx * scale) * size, oy = (y - vy * scale) * size;
      ctx.beginPath();
      for (const ring of feature.loadGeometry()) {
        ring.forEach((p, j) => (j ? ctx.lineTo(p.x * k - ox, p.y * k - oy) : ctx.moveTo(p.x * k - ox, p.y * k - oy)));
        ctx.closePath();
      }
      ctx.fill("evenodd");
      ctx.stroke();
    }
  }
  const alpha = ctx.getImageData(0, 0, size, size).data;
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = alpha[i * 4 + 3] / 255;
  return blur(field, size, Math.max(1, Math.round(BLEND_M / metresPerPixel / 2)));
}

/** The tallest height in each cell of a GRID×GRID split of the tile (for "is anything raised here?"). */
const GRID = 16;
function peaks(heights: ArrayLike<number>): number[] {
  const out = new Array<number>(GRID * GRID).fill(0);
  const step = 256 / GRID;
  for (let row = 0; row < 256; row++) for (let col = 0; col < 256; col++) {
    const cell = Math.floor(row / step) * GRID + Math.floor(col / step);
    const h = heights[row * 256 + col];
    if (h > out[cell]) out[cell] = h;
  }
  return out;
}

async function make(z: number, x: number, y: number): Promise<{ data: ArrayBuffer; peaks: number[] }> {
  const key = `https://nudel.dem/${z}/${x}/${y}`;
  const hit = await cached(key);
  if (hit) {
    const decoded = decodeTerrarium(await pixels(new Blob([hit], { type: "image/png" })));
    return { data: hit, peaks: peaks(decoded) };
  }
  const [elevationResponse, built] = await Promise.all([
    fetch(`${ELEVATION}/${z}/${x}/${y}.png`),
    builtUp(z, x, y).catch(() => null),
  ]);
  if (!elevationResponse.ok) throw new Error(`elevation ${elevationResponse.status}`);
  const rgba = await pixels(await elevationResponse.blob());
  const heights = relativeHeights(z, x, y, decodeTerrarium(rgba), built);
  const canvas = new OffscreenCanvas(256, 256);
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(256, 256);
  encodeTerrarium(heights, image.data);
  ctx.putImageData(image, 0, 0);
  const data = await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer();
  void keep(key, data.slice(0)); // a copy: `data` itself is handed over to the page
  return { data, peaks: peaks(heights) };
}

self.onmessage = async (event: MessageEvent<{ id: number; z: number; x: number; y: number }>) => {
  const { id, z, x, y } = event.data;
  try {
    const { data, peaks } = await make(z, x, y);
    (self as unknown as Worker).postMessage({ id, data, peaks }, [data]);
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, error: String(error) });
  }
};
