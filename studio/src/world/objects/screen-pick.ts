/** Screen-space hit testing for placed objects, independent of Three.js and the DOM. */

export interface ScreenPoint { x: number; y: number; /** clip w: larger is farther from the camera */ w: number }

/** Mercator world (MapLibre's mainMatrix, column-major) → CSS pixels; null when behind the camera. */
export function projectPoint(
  matrix: ArrayLike<number>,
  [x, y, z]: readonly [number, number, number],
  width: number,
  height: number,
): ScreenPoint | null {
  const m = matrix;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (!(cw > 1e-9)) return null;
  return { x: ((cx / cw + 1) / 2) * width, y: ((1 - cy / cw) / 2) * height, w: cw };
}

export interface PickCandidate { id: string; center: ScreenPoint; radiusPx: number }

/** Smallest touch radius, so small or distant objects stay clickable (≈ a 44 px target). */
export const MIN_PICK_RADIUS_PX = 22;

/** The object under the pointer: inside its circle, nearest the camera first, then nearest the pointer. */
export function pickNearest(candidates: readonly PickCandidate[], px: number, py: number): string | null {
  let best: { id: string; w: number; d: number } | null = null;
  for (const c of candidates) {
    const d = Math.hypot(c.center.x - px, c.center.y - py);
    if (d > Math.max(c.radiusPx, MIN_PICK_RADIUS_PX)) continue;
    if (!best || c.center.w < best.w - 1e-12 || (Math.abs(c.center.w - best.w) <= 1e-12 && d < best.d)) {
      best = { id: c.id, w: c.center.w, d };
    }
  }
  return best?.id ?? null;
}
