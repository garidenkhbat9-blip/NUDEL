// Shared by native caps and custom details. Preparation starts before either
// fade becomes visible, and there is deliberately no upper zoom cutoff.
export const BUILDING_LOD = {
  prepareZoom: 13.5,
  roofStart: 13.8, roofFull: 16.2,
  windowStart: 14, windowFull: 16.8,
  detailStart: 14.8, detailFull: 17.3,
  distanceStart: 1100, distanceEnd: 1400,
  arrivalMs: 450,
} as const;

// Retain an existing crown until its entire footprint has crossed the shader's
// fade-out range. Previously selection dropped it at the START of that fade.
export function crownInRange(distance: number, radius: number, selected: boolean): boolean {
  return distance - radius < (selected ? BUILDING_LOD.distanceEnd : BUILDING_LOD.distanceStart);
}

export function smoothRange(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export function buildingDetailWeights(zoom: number, neon = false) {
  return {
    roof: smoothRange(BUILDING_LOD.roofStart, BUILDING_LOD.roofFull, zoom),
    // Neon reveals a faint facade impression earlier. Fixed physical pane size
    // and pixel filtering keep distant windows small; close detail never cuts out.
    windows: smoothRange(neon ? 13.6 : BUILDING_LOD.windowStart, neon ? 16.4 : BUILDING_LOD.windowFull, zoom),
    density: smoothRange(BUILDING_LOD.detailStart, BUILDING_LOD.detailFull, zoom),
  };
}

export function roofOpacityExpression(): number {
  // Roof color is a surface material, not a detail LOD. Translucent native
  // extrusions composite over the body and change hue as their opacity changes.
  return 1;
}
