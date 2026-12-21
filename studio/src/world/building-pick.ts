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

/** Screen position of a ground point at an altitude (CSS px), or null behind the camera. */
export type Projector = (lng: number, lat: number, altitude: number) => { x: number; y: number } | null;

const inScreenRing = (px: number, py: number, ring: { x: number; y: number }[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a.y > py) !== (b.y > py) && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

/**
 * Exact version of entryAltitude for the real camera: the highest altitude at which the building's
 * cross-section, drawn on screen, covers the pixel. Along one view ray altitude only falls with
 * distance, so the building entered highest is the one in front.
 */
export function screenEntryAltitude(project: Projector, px: number, py: number, b: { base: number; height: number; polygons: Polygon[] }, steps = 64): number {
  const top = Math.max(b.height, b.base);
  const bottom = Math.min(b.height, b.base);
  for (let i = 0; i <= steps; i++) {
    const altitude = top - ((top - bottom) * i) / steps;
    const covered = b.polygons.some(([outer]) => {
      const ring = outer?.map(([lng, lat]) => project(lng, lat, altitude));
      return !!ring && ring.length >= 3 && ring.every(Boolean) && inScreenRing(px, py, ring as { x: number; y: number }[]);
    });
    if (covered) return altitude;
  }
  return -1;
}

/** frontmost() with the real camera projection. */
export function frontmostOnScreen<T>(candidates: BuildingCandidate<T>[], project: Projector, px: number, py: number): T | null {
  let best: { value: T; altitude: number } | null = null;
  for (const c of candidates) {
    const altitude = screenEntryAltitude(project, px, py, c);
    if (altitude >= 0 && (!best || altitude > best.altitude)) best = { value: c.value, altitude };
  }
  return best?.value ?? candidates[0]?.value ?? null;
}
