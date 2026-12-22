import { PbfReader } from "pbf";
import { VectorTile } from "@mapbox/vector-tile";

/**
 * Street routing for walking modules (the robot): the admin sets a few points, the route between
 * them follows the city's roads, so it never cuts through buildings, parks or trees, and a route
 * across the whole city needs only a handful of points.
 *
 * Roads come from the same OpenFreeMap tiles the map draws (the "transportation" layer).
 */
export type LngLat = [number, number];

const M_PER_DEG = 111_320;
/** Roads a giant robot may walk on: streets, not footpaths, rails or ferries. */
// No "service": driveways, parking aisles and passages run through yards and under buildings.
const WALKABLE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "minor"]);

export interface RoadGraph {
  /** Node positions, lng/lat. */
  nodes: LngLat[];
  /** Neighbours of each node with the edge length in metres. */
  edges: { to: number; m: number }[][];
}

const metres = (a: LngLat, b: LngLat) => {
  const k = Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * M_PER_DEG;
};

/** Builds a road graph from road lines; lines meeting at the same point (≈1 m) are joined. */
export function buildGraph(lines: readonly LngLat[][]): RoadGraph {
  const nodes: LngLat[] = [];
  const edges: { to: number; m: number }[][] = [];
  const index = new Map<string, number>();
  const node = (p: LngLat) => {
    const key = `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
    let i = index.get(key);
    if (i === undefined) { i = nodes.length; nodes.push(p); edges.push([]); index.set(key, i); }
    return i;
  };
  const link = (a: number, b: number) => {
    if (a === b || edges[a].some((e) => e.to === b)) return;
    const m = metres(nodes[a], nodes[b]);
    edges[a].push({ to: b, m }); edges[b].push({ to: a, m });
  };
  for (const line of lines) for (let i = 1; i < line.length; i++) link(node(line[i - 1]), node(line[i]));
  // Tile edges cut roads; join each loose end to the nearest other node within a few metres.
  const grid = new Map<string, number[]>();
  const cell = (p: LngLat) => `${Math.floor(p[0] * 2000)},${Math.floor(p[1] * 2000)}`; // ~40 m cells
  nodes.forEach((p, i) => { const k = cell(p); grid.set(k, [...(grid.get(k) ?? []), i]); });
  nodes.forEach((p, i) => {
    if (edges[i].length !== 1) return;
    const [cx, cy] = [Math.floor(p[0] * 2000), Math.floor(p[1] * 2000)];
    let best = -1; let bestM = 8;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
        if (j === i || edges[i].some((e) => e.to === j)) continue;
        const m = metres(p, nodes[j]);
        if (m < bestM) { bestM = m; best = j; }
      }
    }
    if (best >= 0) link(i, best);
  });
  return { nodes, edges };
}

/** The graph node nearest to a point. */
export function nearestNode(graph: RoadGraph, p: LngLat): number {
  let best = -1; let bestM = Infinity;
  graph.nodes.forEach((n, i) => {
    if (!graph.edges[i].length) return;
    const m = metres(p, n);
    if (m < bestM) { bestM = m; best = i; }
  });
  return best;
}

/** Shortest path along roads between two nodes (A*), or null when they are not connected. */
export function shortestPath(graph: RoadGraph, from: number, to: number): number[] | null {
  if (from < 0 || to < 0) return null;
  if (from === to) return [from];
  const g = new Map<number, number>([[from, 0]]);
  const came = new Map<number, number>();
  const open: { n: number; f: number }[] = [{ n: from, f: metres(graph.nodes[from], graph.nodes[to]) }];
  const closed = new Set<number>();
  while (open.length) {
    // Small graphs (a city district): a sorted array is fast enough.
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[k].f) k = i;
    const { n } = open.splice(k, 1)[0];
    if (n === to) {
      const path = [n];
      while (came.has(path[0])) path.unshift(came.get(path[0])!);
      return path;
    }
    if (closed.has(n)) continue;
    closed.add(n);
    for (const e of graph.edges[n]) {
      const tentative = g.get(n)! + e.m;
      if (tentative < (g.get(e.to) ?? Infinity)) {
        g.set(e.to, tentative);
        came.set(e.to, n);
        open.push({ n: e.to, f: tentative + metres(graph.nodes[e.to], graph.nodes[to]) });
      }
    }
  }
  return null;
}

/** Drops points that add nothing (Ramer–Douglas–Peucker, tolerance in metres). */
export function simplify(points: readonly LngLat[], toleranceM = 2): LngLat[] {
  if (points.length <= 2) return [...points];
  const k = Math.cos(points[0][1] * (Math.PI / 180));
  const xy = points.map(([lng, lat]) => [lng * k * M_PER_DEG, lat * M_PER_DEG]);
  const keep = new Uint8Array(points.length); keep[0] = 1; keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = xy[a]; const [bx, by] = xy[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1; let farD = toleranceM;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * xy[i][0] - (bx - ax) * xy[i][1] + bx * ay - by * ax) / len;
      if (d > farD) { farD = d; far = i; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * The street route through the waypoints, in order (and back to the first for a loop).
 * Returns null where two waypoints are not connected by road.
 */
export function routeAlongStreets(graph: RoadGraph, waypoints: readonly LngLat[], closed: boolean): LngLat[] | null {
  const stops = waypoints.map((p) => nearestNode(graph, p));
  if (stops.some((s) => s < 0)) return null;
  const legs = closed ? stops.map((s, i) => [s, stops[(i + 1) % stops.length]]) : stops.slice(1).map((s, i) => [stops[i], s]);
  const out: number[] = [];
  for (const [a, b] of legs) {
    const path = shortestPath(graph, a, b);
    if (!path) return null;
    out.push(...(out.length ? path.slice(1) : path));
  }
  if (closed && out.length > 1 && out[0] === out.at(-1)) out.pop();
  return simplify(out.map((i) => graph.nodes[i]));
}

/* ---------------- tiles ---------------- */

/** z/x/y tiles covering a box (lng/lat) at a zoom. */
export function tilesFor(box: [number, number, number, number], z: number): { z: number; x: number; y: number }[] {
  const n = 2 ** z;
  const tx = (lng: number) => Math.floor(((lng + 180) / 360) * n);
  const ty = (lat: number) => { const s = Math.sin((lat * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n); };
  const out: { z: number; x: number; y: number }[] = [];
  for (let x = tx(box[0]); x <= tx(box[2]); x++) for (let y = ty(box[3]); y <= ty(box[1]); y++) out.push({ z, x, y });
  return out;
}

/** Road lines (lng/lat) of one vector tile. */
export function roadsOfTile(data: ArrayBuffer, z: number, x: number, y: number): LngLat[][] {
  const tile = new VectorTile(new PbfReader(new Uint8Array(data)));
  const layer = tile.layers.transportation;
  if (!layer) return [];
  const lines: LngLat[][] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (f.type !== 2 || !WALKABLE.has(String(f.properties.class))) continue;
    const geo = f.toGeoJSON(x, y, z).geometry;
    if (geo.type === "LineString") lines.push(geo.coordinates as LngLat[]);
    else if (geo.type === "MultiLineString") lines.push(...(geo.coordinates as LngLat[][]));
  }
  return lines;
}

const tileCache = new Map<string, Promise<LngLat[][]>>();

/**
 * Fetches the roads around the waypoints (from the browser's cache when the map already loaded
 * them). The zoom drops for long routes so a city-wide route stays a few dozen tiles.
 */
export async function loadRoads(template: string, waypoints: readonly LngLat[]): Promise<LngLat[][]> {
  const lngs = waypoints.map((p) => p[0]); const lats = waypoints.map((p) => p[1]);
  const margin = 0.006; // ~500 m around, so detours fit
  const box: [number, number, number, number] = [Math.min(...lngs) - margin, Math.min(...lats) - margin, Math.max(...lngs) + margin, Math.max(...lats) + margin];
  let z = 14;
  while (z > 11 && tilesFor(box, z).length > 40) z--;
  const base = template.replace(/[?&]studio-mask=\d+$/, "");
  const lines = await Promise.all(tilesFor(box, z).map(({ z: tz, x, y }) => {
    const url = base.replace("{z}", String(tz)).replace("{x}", String(x)).replace("{y}", String(y));
    let p = tileCache.get(url);
    if (!p) {
      p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => roadsOfTile(data, tz, x, y))
        .catch(() => { tileCache.delete(url); return []; });
      tileCache.set(url, p);
    }
    return p;
  }));
  return lines.flat();
}

/* ---------------- flying above buildings ---------------- */

export interface BuildingShape { ring: LngLat[]; height: number; box: [number, number, number, number] }

/** Building outlines with heights from one vector tile. */
export function buildingsOfTile(data: ArrayBuffer, z: number, x: number, y: number): BuildingShape[] {
  const tile = new VectorTile(new PbfReader(new Uint8Array(data)));
  const layer = tile.layers.building;
  if (!layer) return [];
  const out: BuildingShape[] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (f.type !== 3) continue;
    const height = Number(f.properties.render_height ?? 0);
    if (!(height > 0)) continue;
    const geo = f.toGeoJSON(x, y, z).geometry;
    const polys = geo.type === "Polygon" ? [geo.coordinates as LngLat[][]] : geo.type === "MultiPolygon" ? geo.coordinates as LngLat[][][] : [];
    for (const poly of polys) {
      const ring = poly[0];
      if (!ring?.length) continue;
      const xs = ring.map((p) => p[0]); const ys = ring.map((p) => p[1]);
      out.push({ ring, height, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    }
  }
  return out;
}

const insideRing = (p: LngLat, ring: LngLat[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Height of the tallest building under a point (0 over open ground). */
export function buildingHeightAt(p: LngLat, buildings: readonly BuildingShape[]): number {
  let top = 0;
  for (const b of buildings) {
    if (b.height <= top || p[0] < b.box[0] || p[0] > b.box[2] || p[1] < b.box[1] || p[1] > b.box[3]) continue;
    if (insideRing(p, b.ring)) top = b.height;
  }
  return top;
}

/**
 * Lifts a flight path so it clears every building under it by `clearance` metres: each leg is
 * checked every ~15 m, and both its ends rise above the tallest building found. Points only rise.
 */
export function liftAboveBuildings(points: readonly { at: LngLat; height: number }[], buildings: readonly BuildingShape[], clearance = 25): number[] {
  const heights = points.map((p) => p.height);
  for (let i = 0; i < points.length; i++) heights[i] = Math.max(heights[i], buildingHeightAt(points[i].at, buildings) + clearance);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].at; const b = points[i].at;
    const steps = Math.max(1, Math.ceil(metres(a, b) / 15));
    let top = 0;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      top = Math.max(top, buildingHeightAt([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], buildings));
    }
    if (top > 0) {
      heights[i - 1] = Math.max(heights[i - 1], top + clearance);
      heights[i] = Math.max(heights[i], top + clearance);
    }
  }
  return heights.map((h) => Math.round(h));
}

const buildingCache = new Map<string, Promise<BuildingShape[]>>();

/** Buildings around a flight path, at zoom 14 (or 13 for a very long flight). */
export async function loadBuildings(template: string, points: readonly LngLat[]): Promise<BuildingShape[]> {
  const lngs = points.map((p) => p[0]); const lats = points.map((p) => p[1]);
  const margin = 0.0015;
  const box: [number, number, number, number] = [Math.min(...lngs) - margin, Math.min(...lats) - margin, Math.max(...lngs) + margin, Math.max(...lats) + margin];
  const z = tilesFor(box, 14).length <= 48 ? 14 : 13;
  const base = template.replace(/[?&]studio-mask=\d+$/, "");
  const all = await Promise.all(tilesFor(box, z).slice(0, 120).map(({ z: tz, x, y }) => {
    const url = base.replace("{z}", String(tz)).replace("{x}", String(x)).replace("{y}", String(y));
    let p = buildingCache.get(url);
    if (!p) {
      p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => buildingsOfTile(data, tz, x, y))
        .catch(() => { buildingCache.delete(url); return []; });
      buildingCache.set(url, p);
    }
    return p;
  }));
  return all.flat();
}
