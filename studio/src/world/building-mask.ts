import { inPolygons, type LngLat, type Polygon } from "./building-pick";

/**
 * OpenFreeMap merges neighbouring buildings of the same height into ONE map feature (one id, a
 * MultiPolygon of dozens of footprints). A style filter can only hide whole features, so hiding a
 * building by id hid its whole group, and the highlight lit them all.
 *
 * Instead each hidden building keeps its own footprint. The Studio hides the merged features that
 * contain one, and redraws every other footprint of those features itself ("the rest").
 */
export interface BuildingPiece {
  id: number;
  properties: Record<string, unknown>;
  polygon: Polygon;
}

export interface MaskedBuilding {
  id: number;
  /** Footprint of the hidden building; without one (older drafts) its whole map feature stays hidden. */
  footprint?: Polygon;
}

type GeometryLike = { type: string; coordinates?: unknown };
type FeatureLike = { id?: string | number; properties?: Record<string, unknown> | null; geometry: GeometryLike };

/** Splits map features into one piece per footprint polygon. */
export function piecesOf(features: FeatureLike[]): BuildingPiece[] {
  const pieces: BuildingPiece[] = [];
  for (const f of features) {
    if (typeof f.id !== "number") continue;
    const polygons = f.geometry.type === "Polygon" ? [f.geometry.coordinates as Polygon]
      : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates as Polygon[] : [];
    for (const polygon of polygons) if (polygon?.[0]?.length) pieces.push({ id: f.id, properties: f.properties ?? {}, polygon });
  }
  return pieces;
}

const centre = (ring: LngLat[]): LngLat => {
  const n = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.length - 1 : ring.length;
  let x = 0; let y = 0;
  for (let i = 0; i < n; i++) { x += ring[i][0]; y += ring[i][1]; }
  return [x / n, y / n];
};

/** ~0.1 m: the same vertex seen in two tiles. */
const vertexKey = ([x, y]: LngLat) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;

/**
 * True when `piece` is (part of) the building with this footprint: most of its corners coincide,
 * or each one's centre lies inside the other. Row houses sharing one wall share only two corners,
 * so they are not taken for one another.
 */
export function sameBuilding(piece: Polygon, footprint: Polygon): boolean {
  const a = piece[0]; const b = footprint[0];
  if (!a?.length || !b?.length) return false;
  const corners = new Set(b.map(vertexKey));
  const unique = new Set(a.map(vertexKey));
  let shared = 0;
  for (const k of unique) if (corners.has(k)) shared++;
  if (shared >= 3 && shared >= 0.5 * Math.min(unique.size, corners.size)) return true;
  return inPolygons(centre(a), [footprint]) && inPolygons(centre(b), [piece]);
}

/** Ids whose whole map feature has to be hidden. */
export function maskedIds(hidden: readonly MaskedBuilding[]): number[] {
  return [...new Set(hidden.map((b) => b.id))];
}

/** Stable key of a polygon, to draw a footprint that two tiles both carry only once. */
const polygonKey = (polygon: Polygon) => polygon[0].map(vertexKey).join(";");

/**
 * The footprints to draw again: every piece of a hidden feature except the hidden buildings
 * themselves (and nothing for an older entry without a footprint, which hides its whole feature).
 */
export function restOf(features: FeatureLike[], hidden: readonly MaskedBuilding[]): BuildingPiece[] {
  const byId = new Map<number, MaskedBuilding[]>();
  for (const b of hidden) byId.set(b.id, [...(byId.get(b.id) ?? []), b]);
  const seen = new Set<string>();
  const rest: BuildingPiece[] = [];
  for (const piece of piecesOf(features)) {
    const own = byId.get(piece.id);
    if (!own) continue;
    if (own.some((b) => !b.footprint)) continue;
    if (own.some((b) => sameBuilding(piece.polygon, b.footprint!))) continue;
    const key = polygonKey(piece.polygon);
    if (seen.has(key)) continue;
    seen.add(key);
    rest.push(piece);
  }
  return rest;
}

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
