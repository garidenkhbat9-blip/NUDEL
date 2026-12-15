import { localPosition, originAt } from "maplibre-landmarks";

// Rendered vector geometry contains projection subdivisions on straight walls.
// Collapse only redundant points (1 cm tolerance), not architectural corners.
// Besides reducing triangles, this stops window coordinates restarting at each
// subdivision instead of spanning the entire real wall.
export function facadeRing(ring: number[][]): number[][] {
  const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0]
    && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (open.length < 4) return open;
  const origin = originAt([open[0][0], open[0][1]]);
  const local = open.map(point => localPosition(origin, [point[0], point[1]]));
  const redundant = (i: number, j: number, k: number) => {
    const a = local[i], b = local[j], c = local[k];
    const dx = c[0] - a[0], dz = c[2] - a[2], length2 = dx * dx + dz * dz;
    if (length2 < 1e-10) return false;
    const t = ((b[0] - a[0]) * dx + (b[2] - a[2]) * dz) / length2;
    const distance = Math.abs(dx * (b[2] - a[2]) - dz * (b[0] - a[0])) / Math.sqrt(length2);
    return t >= 0 && t <= 1 && distance <= 0.01;
  };
  const kept: number[] = [];
  for (let i = 0; i < open.length; i++) {
    while (kept.length >= 2 && redundant(kept[kept.length - 2], kept[kept.length - 1], i)) kept.pop();
    kept.push(i);
  }
  while (kept.length > 3 && redundant(kept[kept.length - 2], kept[kept.length - 1], kept[0])) kept.pop();
  while (kept.length > 3 && redundant(kept[kept.length - 1], kept[0], kept[1])) kept.shift();
  return kept.length >= 3 ? kept.map(i => open[i]) : open;
}
