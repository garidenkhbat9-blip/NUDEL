/**
 * Studio: the line a walker follows, made from the route drawn on the map.
 *
 * A spline through a street route's few far-apart corner points swings wide at every corner
 * (off the drawn line and through buildings). Instead the drawn line is kept exactly: each
 * corner is rounded by a small arc and the whole loop is resampled densely, so a spline through
 * these points hugs the drawn line.
 */
export type XZ = [number, number];

const dist = (a: XZ, b: XZ) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Drop consecutive duplicates (also last == first on a closed loop). */
function distinct(points: XZ[], closed: boolean): XZ[] {
  const out: XZ[] = [];
  for (const p of points) if (!out.length || dist(out[out.length - 1], p) > 0.05) out.push(p);
  while (closed && out.length > 2 && dist(out[0], out[out.length - 1]) <= 0.05) out.pop();
  return out;
}

/**
 * The drawn loop with corners rounded to at most `radius` metres, sampled every `spacing` metres.
 * Straight parts stay exactly on the drawn line.
 */
export function roundedLoop(points: XZ[], radius = 6, spacing = 1): XZ[] {
  const pts = distinct(points, true);
  const n = pts.length;
  if (n < 3) return pts;
  // Corner i is replaced by: entry point, arc (quadratic, control = corner), exit point.
  const corners: XZ[][] = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = dist(a, p), lb = dist(p, b);
    const d1: XZ = [(p[0] - a[0]) / la, (p[1] - a[1]) / la];
    const d2: XZ = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const turn = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));
    if (turn < 0.05) return [p];
    const t = Math.min(radius * Math.tan(Math.min(turn, 2.8) / 2), la * 0.45, lb * 0.45);
    const s: XZ = [p[0] - d1[0] * t, p[1] - d1[1] * t];
    const e: XZ = [p[0] + d2[0] * t, p[1] + d2[1] * t];
    const k = Math.max(2, Math.ceil((t * turn) / spacing));
    const arc: XZ[] = [];
    for (let j = 0; j <= k; j++) {
      const u = j / k, v = 1 - u;
      arc.push([v * v * s[0] + 2 * u * v * p[0] + u * u * e[0], v * v * s[1] + 2 * u * v * p[1] + u * u * e[1]]);
    }
    return arc;
  });
  const line = distinct(corners.flat(), true);
  // Resample evenly along the closed line.
  const out: XZ[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const len = dist(a, b);
    const k = Math.max(1, Math.ceil(len / spacing));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/** Largest distance from any sample of `path` to the drawn closed polyline `drawn`. */
export function maxDeviation(path: XZ[], drawn: XZ[]): number {
  const segDist = (p: XZ, a: XZ, b: XZ) => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
  };
  let worst = 0;
  for (const p of path) {
    let best = Infinity;
    for (let i = 0; i < drawn.length; i++) best = Math.min(best, segDist(p, drawn[i], drawn[(i + 1) % drawn.length]));
    worst = Math.max(worst, best);
  }
  return worst;
}
