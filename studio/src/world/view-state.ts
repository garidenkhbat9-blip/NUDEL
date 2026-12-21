import type { EnvironmentKey, Phase, VisualMode } from "@nudel/map/environment-theme";

export type TimeChoice = "auto" | "day" | "night";

export const UB_CENTER: [number, number] = [106.9176, 47.9189];
export const INITIAL_VIEW = { zoom: 16, pitch: 58, bearing: -15 } as const;

export function effectivePhase(choice: TimeChoice, auto: () => Phase): Phase {
  return choice === "auto" ? auto() : choice;
}

export function themeKey(visual: VisualMode, phase: Phase): EnvironmentKey {
  return `${visual}-${phase}`;
}

/** 47.91890° N, 106.91760° E — fixed 5 decimals (~1 m), hemisphere letters. */
export function formatCoords(lng: number, lat: number, locale = "mn-MN"): string {
  const fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${fmt.format(Math.abs(lat))}° ${ns}, ${fmt.format(Math.abs(lng))}° ${ew}`;
}

/** Compass heading 0–359 for a MapLibre bearing (which may be negative). */
export function headingDegrees(bearing: number): number {
  return ((Math.round(bearing) % 360) + 360) % 360;
}
