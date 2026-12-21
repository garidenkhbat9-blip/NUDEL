import type { LngLat, Polygon } from "./building-pick";

/**
 * A hidden NUDEL building. OpenFreeMap merges neighbouring same-height buildings into ONE map
 * feature (one id for dozens of footprints), so a hidden building is known by its own footprint;
 * tile-mask.ts cuts exactly that footprint out of the map.
 */
export interface MaskedBuilding {
  id: number;
  /** Footprint of the hidden building; without one (older drafts) its whole map feature stays hidden. */
  footprint?: Polygon;
  /** Every piece of it the map tiles carry (a building on a tile edge comes cut in two). */
  parts?: Polygon[];
}

const inRing = (p: LngLat, ring: LngLat[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};
const ringArea = (ring: LngLat[]) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
};

/** Two footprint pieces of one building: shared corners (~0.2 m) or a centre inside the other. */
function samePiece(a: Polygon, b: Polygon): boolean {
  const ra = a[0]; const rb = b[0];
  if (!ra?.length || !rb?.length) return false;
  const corners = ra.length > 1 && ra[0][0] === ra.at(-1)![0] && ra[0][1] === ra.at(-1)![1] ? ra.slice(0, -1) : ra;
  let shared = 0;
  for (const p of corners) if (rb.some((q) => Math.abs(p[0] - q[0]) < 3e-6 && Math.abs(p[1] - q[1]) < 3e-6)) shared++;
  // Three corners: one building cut in two at a tile edge (row houses share only two).
  if (shared >= 3 || inRing(centre(ra), rb) || inRing(centre(rb), ra)) return true;
  // Tiles overlap a little at their edges, so two cuts of one building overlap: a corner of one,
  // nudged 5% towards its own centre, lies inside the other. Neighbours only touch.
  const inside = (ring: LngLat[], other: LngLat[]) => {
    const [cx, cy] = centre(ring);
    return ring.some(([x, y]) => inRing([x + (cx - x) * 0.05, y + (cy - y) * 0.05], other));
  };
  return inside(ra, rb) || inside(rb, ra);
}

/**
 * All pieces of the clicked building among the same-id polygons the map has loaded: the clicked
 * piece, and every piece linked to it through shared corners or overlap. The largest becomes its
 * footprint (for fitting a new model); all are cut out of the map.
 */
export function wholeBuilding(picked: Polygon, candidates: readonly Polygon[]): { footprint: Polygon; parts: Polygon[] } {
  const parts: Polygon[] = [picked];
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of candidates) {
      if (parts.includes(c) || !parts.some((p) => samePiece(c, p))) continue;
      parts.push(c);
      grew = true;
    }
  }
  const footprint = parts.reduce((best, p) => (ringArea(p[0]) > ringArea(best[0]) ? p : best), picked);
  return { footprint, parts };
}

export interface BuildingPiece {
  id: number;
  properties: Record<string, unknown>;
  polygon: Polygon;
}

const centre = (ring: LngLat[]): LngLat => {
  const n = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.length - 1 : ring.length;
  let x = 0; let y = 0;
  for (let i = 0; i < n; i++) { x += ring[i][0]; y += ring[i][1]; }
  return [x / n, y / n];
};

/**
 * Pieces as a GeoJSON FeatureCollection (ids and properties kept, so the map's styling applies).
 * Plain copies: objects read back from MapLibre (e.g. prototype-less properties) cannot be sent
 * to its worker again.
 */
export function toFeatureCollection(pieces: readonly BuildingPiece[]) {
  return {
    type: "FeatureCollection" as const,
    features: pieces.map((p) => ({
      type: "Feature" as const,
      id: p.id,
      properties: JSON.parse(JSON.stringify(p.properties)) as Record<string, unknown>,
      geometry: { type: "Polygon" as const, coordinates: JSON.parse(JSON.stringify(p.polygon)) as Polygon },
    })),
  };
}

/** A short key telling hidden buildings apart (their map id is shared by a whole group). */
export function footprintKey(id: number, footprint?: Polygon): string {
  if (!footprint?.[0]?.length) return String(id);
  const [x, y] = centre(footprint[0]);
  return `${id}@${x.toFixed(6)},${y.toFixed(6)}`;
}
