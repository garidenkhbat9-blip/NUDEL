import { ROAD_SPECS, laneOffsets } from "./road-spec";

/** A point in a local metric frame: x east, z south (metres). */
export type P = [number, number];

export interface RoadLine { points: P[]; cls: string; oneway: number }

export interface Lane {
  points: P[];
  /** Cumulative length at each point. */
  cum: number[];
  length: number;
  speed: number;
}

/** Joins tile-clipped pieces of the same road whose ends meet (within `tolerance` metres). */
export function joinLines(lines: RoadLine[], tolerance = 0.6): RoadLine[] {
  const pending = lines.map((l) => ({ ...l, points: [...l.points] }));
  const out: RoadLine[] = [];
  const near = (a: P, b: P) => Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
  while (pending.length) {
    const line = pending.pop()!;
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pending.length; i++) {
        const o = pending[i];
        if (o.cls !== line.cls || o.oneway !== line.oneway) continue;
        const head = line.points[0];
        const tail = line.points[line.points.length - 1];
        // One-way pieces only join head-to-tail so their direction is kept.
        if (near(tail, o.points[0])) line.points.push(...o.points.slice(1));
        else if (near(o.points[o.points.length - 1], head)) line.points.unshift(...o.points.slice(0, -1));
        else if (!line.oneway && near(tail, o.points[o.points.length - 1])) line.points.push(...[...o.points].reverse().slice(1));
        else if (!line.oneway && near(o.points[0], head)) line.points.unshift(...[...o.points].reverse().slice(0, -1));
        else continue;
        pending.splice(i, 1);
        grew = true;
        break;
      }
    }
    out.push(line);
  }
  return out;
}

/** Shifts a polyline `d` metres to the right of its direction of travel (right-hand traffic). */
export function offsetRight(points: P[], d: number): P[] {
  if (d === 0 || points.length < 2) return points.map((p) => [p[0], p[1]] as P);
  const normals = points.slice(0, -1).map((p, i) => {
    const q = points[i + 1];
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const len = Math.hypot(dx, dz) || 1;
    // x east, z south (north up): the right of (dx, dz) is (-dz, dx).
    return [-dz / len, dx / len] as P;
  });
  return points.map((p, i) => {
    const a = normals[Math.max(0, i - 1)];
    const b = normals[Math.min(normals.length - 1, i)];
    let nx = a[0] + b[0];
    let nz = a[1] + b[1];
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    // Keep lanes parallel through bends (limited so sharp corners do not spike).
    const cos = Math.max(0.5, nx * b[0] + nz * b[1]);
    return [p[0] + (nx * d) / cos, p[1] + (nz * d) / cos] as P;
  });
}

export function makeLane(points: P[], speed: number): Lane {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, cum, length: cum[cum.length - 1], speed };
}

/** Every driving lane of the given roads, each running in its direction of travel. */
export function buildLanes(lines: RoadLine[], minLength = 40): Lane[] {
  const lanes: Lane[] = [];
  for (const line of joinLines(lines)) {
    const spec = ROAD_SPECS[line.cls];
    if (!spec || line.points.length < 2) continue;
    const forward = line.oneway === -1 ? [...line.points].reverse() : line.points;
    const directions = line.oneway ? [forward] : [forward, [...forward].reverse()];
    for (const dir of directions) {
      for (const off of laneOffsets(spec, !!line.oneway)) {
        const lane = makeLane(offsetRight(dir, off), spec.speed);
        if (lane.length >= minLength) lanes.push(lane);
      }
    }
  }
  return lanes;
}

/** Position and direction (unit vector) `s` metres along a lane. */
export function pointAt(lane: Lane, s: number): { x: number; z: number; dx: number; dz: number } {
  const t = Math.max(0, Math.min(lane.length, s));
  let i = 1;
  while (i < lane.cum.length - 1 && lane.cum[i] < t) i++;
  const a = lane.points[i - 1];
  const b = lane.points[i];
  const seg = lane.cum[i] - lane.cum[i - 1] || 1;
  const u = (t - lane.cum[i - 1]) / seg;
  const dx = (b[0] - a[0]) / seg;
  const dz = (b[1] - a[1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, dx, dz };
}

/** How many cars fit the visible streets without crowding them (one per ~`spacing` m of lane). */
export function carBudget(lanes: Lane[], cap: number, spacing = 70): number {
  const total = lanes.reduce((a, l) => a + l.length, 0);
  return Math.min(cap, Math.floor(total / spacing));
}
