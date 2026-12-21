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
