import type { Geometry } from 'geojson';

export type Coordinate = [longitude: number, latitude: number];
export type Ring = number[][];
export type Rings = Ring[];
type Bounds = [west: number, south: number, east: number, north: number];
/** Where tile edges cut this building; NaN on sides that end in a real wall. */
type Cuts = Bounds;

const METERS_PER_DEGREE = 111_320;
const SAME = 1e-9;
const same = (a: number, b: number) => Math.abs(a - b) < SAME;

function insideRing([longitude, latitude]: Coordinate, ring: Ring) {
  if (ring.length < 3) return false;
  const lng = longitude - 360 * Math.round((longitude - ring[0][0]) / 360);
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i];
    const [previousX, previousY] = ring[j];
    if ((y > latitude) !== (previousY > latitude)
      && lng < x + (previousX - x) * (latitude - y) / (previousY - y)) inside = !inside;
  }
  return inside;
}

export function polygonsOf(geometry: Geometry): Rings[] {
  return geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
}

export function polygonContains([outline, ...holes]: Rings, point: Coordinate) {
  return !!outline && insideRing(point, outline) && !holes.some(hole => insideRing(point, hole));
}

function boundsOf(polygons: Rings[]): Bounds {
  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [outline] of polygons) for (const [x, y] of outline ?? []) {
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
  }
  return bounds;
}

/** An edge made by the tile cutting the building, not a real wall. */
function isCut(a: number[], b: number[], [west, south, east, north]: Cuts) {
  return (same(a[0], b[0]) && (same(a[0], west) || same(a[0], east)))
    || (same(a[1], b[1]) && (same(a[1], south) || same(a[1], north)));
}

/** A courtyard cut by the tile edge is open there: make it a notch, not a hole behind a thin wall. */
function openCutHoles([outline, ...holes]: Rings, cuts: Cuts): Rings {
  let outer = outline;
  const closed: Rings = [];
  for (const hole of holes) {
    const points = hole.slice(0, -1);
    const cut = points.findIndex((point, i) => isCut(point, points[(i + 1) % points.length], cuts));
    const start = points[cut], end = points[(cut + 1) % points.length];
    const axis = start && same(start[0], end[0]) ? 0 : 1;
    const along = 1 - axis;
    const edge = cut < 0 ? -1 : outer.findIndex((a, i) => {
      const b = outer[i + 1];
      return b && same(a[axis], b[axis]) && same(a[axis], start[axis])
        && Math.min(a[along], b[along]) <= Math.min(start[along], end[along]) + SAME
        && Math.max(a[along], b[along]) >= Math.max(start[along], end[along]) - SAME;
    });
    if (edge < 0) { closed.push(hole); continue; }
    // Walk the courtyard from the corner nearest the outer edge's start to the other one.
    let path = [...points.slice(cut + 1), ...points.slice(0, cut + 1)];
    const from = outer[edge][along];
    if (Math.abs(path[0][along] - from) > Math.abs(path[path.length - 1][along] - from)) path = path.reverse();
    outer = [...outer.slice(0, edge + 1), ...path, ...outer.slice(edge + 1)];
  }
  return [outer, ...closed];
}

/** Moves walls outward (courtyard walls inward). Tile cuts stay put; corners are bounded. */
export function expandRing(ring: Ring, meters: number, hole = false, cuts?: Cuts): Ring {
  const points = ring.slice(0, -1).filter((point, i, all) => {
    const previous = all[(i + all.length - 1) % all.length];
    return !same(point[0], previous[0]) || !same(point[1], previous[1]);
  });
  if (points.length < 3) return ring;
  const scale = Math.cos(points[0][1] * Math.PI / 180);
  const flat = points.map(([x, y]) => [x * scale, y]);
  let area = 0;
  flat.forEach(([x, y], i) => { const [nextX, nextY] = flat[(i + 1) % flat.length]; area += x * nextY - nextX * y; });
  const distance = (area > 0 ? 1 : -1) * (hole ? -1 : 1) * meters / METERS_PER_DEGREE;
  const edges = flat.map((from, i) => {
    const next = (i + 1) % flat.length;
    const x = flat[next][0] - from[0], y = flat[next][1] - from[1], length = Math.hypot(x, y);
    return { x: y / length, y: -x / length, by: cuts && isCut(points[i], points[next], cuts) ? 0 : distance };
  });
  const moved = flat.map(([x, y], i) => {
    const a = edges[(i + flat.length - 1) % flat.length], b = edges[i];
    const cross = a.x * b.y - a.y * b.x;
    let shiftX: number, shiftY: number;
    if (Math.abs(cross) < .05) {
      const by = (a.by + b.by) / 2;
      shiftX = a.x * by; shiftY = a.y * by;
    } else {
      shiftX = (a.by * b.y - b.by * a.y) / cross;
      shiftY = (b.by * a.x - a.by * b.x) / cross;
    }
    const limit = 3 * Math.abs(distance) / Math.max(Math.hypot(shiftX, shiftY), 1e-15);
    const bounded = Math.min(1, limit);
    return [(x + shiftX * bounded) / scale, y + shiftY * bounded];
  });
  return [...moved, moved[0]];
}

/**
 * The one building around a point. Tiles merge all equally tall buildings into one
 * feature and cut large ones at tile edges, so pick the polygon containing the point,
 * then follow its overlapping pieces into the neighboring tiles.
 */
export function footprintAt(tiles: Rings[][], point: Coordinate): { polygon: Rings; cuts: Cuts }[] {
  const candidates = tiles.flatMap((polygons, tile) => {
    const bounds = boundsOf(polygons);
    return polygons.filter(polygon => polygon[0]?.length).map(polygon => ({ tile, polygon, bounds }));
  });
  const found = candidates.filter(candidate => polygonContains(candidate.polygon, point));
  const overlaps = (a: Rings, b: Rings) => a[0].some(vertex => polygonContains(b, vertex as Coordinate))
    || b[0].some(vertex => polygonContains(a, vertex as Coordinate));
  for (let i = 0; i < found.length; i++) {
    for (const candidate of candidates) {
      if (!found.includes(candidate) && candidate.tile !== found[i].tile
        && overlaps(candidate.polygon, found[i].polygon)) found.push(candidate);
    }
  }
  const boxes = found.map(({ polygon }) => boundsOf([polygon]));
  return found.map(({ polygon, bounds }, index) => ({
    polygon,
    // A tile edge only cut this building if a neighboring piece continues past it.
    cuts: bounds.map((value, side) => boxes.some((box, other) => other !== index
      && box[side % 2] + SAME < value && box[side % 2 + 2] - SAME > value) ? value : NaN) as Cuts,
  }));
}

/** Slightly larger copy of a footprint piece, ready to be drawn around the rendered walls. */
export function expandPiece({ polygon, cuts }: { polygon: Rings; cuts: Cuts }, meters: number): Rings {
  return openCutHoles(polygon, cuts).map((ring, index) => expandRing(ring, meters, index > 0, cuts));
}
