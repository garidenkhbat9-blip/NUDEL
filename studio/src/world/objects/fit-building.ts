import type { Polygon } from "../building-pick";
import type { PlacedObject } from "./model";

/**
 * Puts a model exactly where a hidden NUDEL building stood: on its footprint, turned like it,
 * as wide, long and tall as it was.
 */
export interface BuildingRect {
  lng: number;
  lat: number;
  /** Direction of the long side, degrees clockwise from east (the Studio's heading convention). */
  heading: number;
  /** Long and short side of the smallest rectangle around the footprint, metres. */
  long: number;
  short: number;
}

const M_PER_DEG = 111_320;

type P = [number, number];
const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function hull(points: P[]): P[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const lower: P[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop(); lower.push(p); }
  const upper: P[] = [];
  for (const p of [...pts].reverse()) { while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop(); upper.push(p); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** The smallest rectangle around a footprint (any rotation), in metres and degrees. */
export function footprintRect(footprint: Polygon): BuildingRect | null {
  const ring = footprint[0];
  if (!ring || ring.length < 3) return null;
  const lng0 = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
  // Local metres: x east, y north.
  const h = hull(ring.map(([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * M_PER_DEG] as P));
  if (h.length < 3) return null;
  let best: { area: number; angle: number; minU: number; maxU: number; minV: number; maxV: number } | null = null;
  for (let i = 0; i < h.length; i++) {
    const [ax, ay] = h[i]; const [bx, by] = h[(i + 1) % h.length];
    const angle = Math.atan2(by - ay, bx - ax);
    const ux = Math.cos(angle); const uy = Math.sin(angle);
    let minU = Infinity; let maxU = -Infinity; let minV = Infinity; let maxV = -Infinity;
    for (const [x, y] of h) {
      const u = x * ux + y * uy; const v = -x * uy + y * ux;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (!best || area < best.area - 1e-9) best = { area, angle, minU, maxU, minV, maxV };
  }
  const b = best!;
  const lenU = b.maxU - b.minU; const lenV = b.maxV - b.minV;
  const cu = (b.minU + b.maxU) / 2; const cv = (b.minV + b.maxV) / 2;
  const ux = Math.cos(b.angle); const uy = Math.sin(b.angle);
  const cx = cu * ux - cv * uy; const cy = cu * uy + cv * ux;
  // Long side direction as an anticlockwise angle from east, then as a clockwise heading.
  const longAngle = lenU >= lenV ? b.angle : b.angle + Math.PI / 2;
  const heading = ((((-longAngle * 180) / Math.PI) % 180) + 180) % 180;
  return { lng: lng0 + cx / kx, lat: lat0 + cy / M_PER_DEG, heading, long: Math.max(lenU, lenV), short: Math.min(lenU, lenV) };
}

export type FitMode = "exact" | "proportional";

/**
 * The placement that fills the building's spot. `base` is the model's own size [width, height, length].
 * exact: stretched to the footprint and the building's height. proportional: one scale, as big as
 * fits on the footprint. The model's longer side runs along the building's longer side.
 */
export function fitToBuilding(
  base: readonly [number, number, number],
  building: { footprint: Polygon; height: number },
  mode: FitMode,
): Pick<PlacedObject, "lng" | "lat" | "altitude" | "heading" | "pitch" | "roll" | "scale" | "stretch"> | null {
  const rect = footprintRect(building.footprint);
  const [bw, bh, bd] = base;
  if (!rect || !(bw > 0) || !(bh > 0) || !(bd > 0)) return null;
  const alongWidth = bw >= bd; // the model's longer side is its width (x) axis
  const heading = alongWidth ? rect.heading : (rect.heading + 90) % 360;
  const [wantW, wantD] = alongWidth ? [rect.long, rect.short] : [rect.short, rect.long];
  const place = { lng: rect.lng, lat: rect.lat, altitude: 0, heading, pitch: 0, roll: 0 };
  if (mode === "exact") {
    const height = building.height > 0 ? building.height : bh;
    const scale = height / bh; // height through scale, footprint through stretch (kept near 1)
    return { ...place, scale, stretch: [wantW / (bw * scale), 1, wantD / (bd * scale)] };
  }
  return { ...place, scale: Math.min(wantW / bw, wantD / bd), stretch: [1, 1, 1] };
}
