/**
 * Mountains around Ulaanbaatar: the elevation the map is given.
 *
 * The city lies in the Tuul valley at ~1290–1340 m, and everything else on the map (streets,
 * buildings, facades, placed objects) is drawn on a flat ground at 0 m. So the map is given
 * heights *above the valley*: the valley and the city stay flat at 0, and the mountains (Bogd
 * Khan, Zaisan, Chingeltei…) rise from it by their real height above it. Built-up land (ger
 * districts climb the northern valleys) is held flat too, by a mask drawn from the map's own
 * land use; the masked and unmasked parts blend over a few hundred metres.
 */

/** Ground at or below this height (m above sea level) is the city's valley floor: flat. */
export const VALLEY_FLOOR_M = 1345;
/** The heights fade out towards this region's edge, so the mountains never end in a wall. */
export const REGION: [west: number, south: number, east: number, north: number] = [106.45, 47.62, 107.45, 48.18];
const EDGE_FADE_DEG = 0.07;

/** Terrarium encoding (AWS Terrain Tiles): height = R·256 + G + B/256 − 32768. */
export function decodeTerrarium(rgba: ArrayLike<number>, out = new Float32Array(rgba.length / 4)): Float32Array {
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = rgba[p] * 256 + rgba[p + 1] + rgba[p + 2] / 256 - 32768;
  return out;
}

export function encodeTerrarium(heights: ArrayLike<number>, rgba: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0, p = 0; i < heights.length; i++, p += 4) {
    const v = Math.max(0, Math.min(65535.99, heights[i] + 32768));
    rgba[p] = Math.floor(v / 256);
    rgba[p + 1] = Math.floor(v) % 256;
    rgba[p + 2] = Math.floor((v % 1) * 256);
    rgba[p + 3] = 255;
  }
  return rgba;
}

/** Height above the valley floor, rising from 0 with a soft start (no crease at the foot). */
export function aboveValley(elevation: number, floor = VALLEY_FLOOR_M): number {
  const h = elevation - floor;
  const knee = 30;
  if (h <= 0) return 0;
  return h < knee ? (h * h) / (2 * knee) : h - knee / 2;
}

/** 1 inside the region, falling smoothly to 0 at its edge. */
export function regionWeight(lng: number, lat: number, region = REGION): number {
  const d = Math.min(lng - region[0], region[2] - lng, lat - region[1], region[3] - lat);
  if (d <= 0) return 0;
  const t = Math.min(1, d / EDGE_FADE_DEG);
  return t * t * (3 - 2 * t);
}

/** Lng/lat of pixel (px, py) of a 256 px tile z/x/y (pixel centres). */
export function pixelLngLat(z: number, x: number, y: number, px: number, py: number, size = 256): [number, number] {
  const n = 2 ** z;
  const lng = ((x + (px + 0.5) / size) / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (py + 0.5) / size)) / n))) * 180) / Math.PI;
  return [lng, lat];
}

/** Box blur of a size×size field, in place (three passes ≈ gaussian). */
export function blur(field: Float32Array, size: number, radius: number, passes = 3): Float32Array {
  if (radius < 1) return field;
  const tmp = new Float32Array(field.length);
  const span = 2 * radius + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < size; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += field[y * size + Math.min(size - 1, Math.max(0, k))];
      for (let x = 0; x < size; x++) {
        tmp[y * size + x] = sum / span;
        sum += field[y * size + Math.min(size - 1, x + radius + 1)] - field[y * size + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += tmp[Math.min(size - 1, Math.max(0, k)) * size + x];
      for (let y = 0; y < size; y++) {
        field[y * size + x] = sum / span;
        sum += tmp[Math.min(size - 1, y + radius + 1) * size + x] - tmp[Math.max(0, y - radius) * size + x];
      }
    }
  }
  return field;
}

/**
 * The map's heights for one tile: sea-level elevations in, metres above the valley out, held
 * at 0 where `built` (0..1, built-up land) is 1 and outside the region.
 */
export function relativeHeights(z: number, x: number, y: number, elevations: Float32Array, built: Float32Array | null, size = 256): Float32Array {
  const out = new Float32Array(elevations.length);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const i = py * size + px;
      const [lng, lat] = pixelLngLat(z, x, y, px, py, size);
      const keep = regionWeight(lng, lat) * (1 - (built ? Math.min(1, built[i]) : 0));
      out[i] = keep > 0 ? aboveValley(elevations[i]) * keep : 0;
    }
  }
  return out;
}
