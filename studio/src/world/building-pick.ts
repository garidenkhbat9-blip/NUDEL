/**
 * Picks the building the user actually sees under the cursor in the tilted 3D city.
 *
 * MapLibre's queryRenderedFeatures returns every extruded building the view ray passes through,
 * ordered by drawing order, not by distance. The first hit can therefore be a low building behind
 * (or under) the tower the user clicked, which then disappeared instead of the tower.
 * Here the ray is followed down from the camera: the building it enters first (at the greatest
 * altitude) is the one in front.
 */
export type LngLat = [number, number];
/** One footprint polygon: outer ring first, then holes. */
export type Polygon = LngLat[][];

export interface BuildingCandidate<T> {
  value: T;
  /** Bottom and top of the extrusion in metres above ground. */
  base: number;
  height: number;
  polygons: Polygon[];
}

function inRing(p: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inPolygons(p: LngLat, polygons: Polygon[]): boolean {
  return polygons.some(([outer, ...holes]) => outer && inRing(p, outer) && !holes.some((h) => inRing(p, h)));
}

/**
 * The altitude (m) at which the view ray enters the building, or -1 if it misses.
 * `rayAt(altitude)` gives the ground position of the view ray at that altitude.
 */
export function entryAltitude(rayAt: (altitude: number) => LngLat, b: { base: number; height: number; polygons: Polygon[] }, steps = 48): number {
  const top = Math.max(b.height, b.base);
  const bottom = Math.min(b.height, b.base);
  for (let i = 0; i <= steps; i++) {
    const altitude = top - ((top - bottom) * i) / steps;
    if (inPolygons(rayAt(altitude), b.polygons)) return altitude;
  }
  return -1;
}

/** The candidate in front (entered highest by the view ray); falls back to the first candidate. */
export function frontmost<T>(candidates: BuildingCandidate<T>[], rayAt: (altitude: number) => LngLat): T | null {
  let best: { value: T; altitude: number } | null = null;
  for (const c of candidates) {
    const altitude = entryAltitude(rayAt, c);
    if (altitude >= 0 && (!best || altitude > best.altitude)) best = { value: c.value, altitude };
  }
  return best?.value ?? candidates[0]?.value ?? null;
}

/** Polygons of a GeoJSON Polygon / MultiPolygon geometry (anything else gives none). */
export function polygonsOf(geometry: { type: string; coordinates?: unknown }): Polygon[] {
  if (geometry.type === "Polygon") return [geometry.coordinates as Polygon];
  if (geometry.type === "MultiPolygon") return geometry.coordinates as Polygon[];
  return [];
}
