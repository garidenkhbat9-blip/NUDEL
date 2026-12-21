import type { ExpressionSpecification } from "maplibre-gl";

/**
 * Real-world cross-sections of Ulaanbaatar streets by OpenMapTiles class.
 * One source of truth for the kinetic road surface (road-markings.ts) and the traffic lanes
 * (road-network.ts), so cars always drive in the middle of a painted lane.
 */
export interface RoadSpec {
  /** Carriageway width in metres (kerb to kerb). */
  width: number;
  /** Lanes in each direction on a two-way road. */
  lanesPerDirection: number;
  /** Typical traffic speed in m/s. */
  speed: number;
}

export const ROAD_SPECS: Record<string, RoadSpec> = {
  motorway: { width: 18, lanesPerDirection: 2, speed: 16 },
  trunk: { width: 16, lanesPerDirection: 2, speed: 14 },
  primary: { width: 16, lanesPerDirection: 2, speed: 12.5 },
  secondary: { width: 13, lanesPerDirection: 2, speed: 11 },
  tertiary: { width: 9, lanesPerDirection: 1, speed: 9.5 },
  minor: { width: 7, lanesPerDirection: 1, speed: 7.5 },
};

export const KINETIC_CLASSES = Object.keys(ROAD_SPECS);

/** Lane centres, metres to the right of the centre line, for traffic in one direction. */
export function laneOffsets(spec: RoadSpec, oneway: boolean): number[] {
  if (oneway) {
    // All lanes run one way: spread them across the whole carriageway.
    const lanes = spec.lanesPerDirection * 2;
    const w = spec.width / lanes;
    return Array.from({ length: lanes }, (_, i) => -spec.width / 2 + w * (i + 0.5));
  }
  const w = spec.width / 2 / spec.lanesPerDirection;
  return Array.from({ length: spec.lanesPerDirection }, (_, i) => w * (i + 0.5));
}

/** Ground metres per CSS pixel at zoom 0 for a 512 px world at Ulaanbaatar's latitude (47.9°). */
const METRES_PER_PX_Z0 = (40_075_016.686 * Math.cos((47.9 * Math.PI) / 180)) / 512;

/**
 * A zoom expression that keeps a width of `metres` (a number or a per-feature expression)
 * true to scale on the ground: pixels double with every zoom level.
 */
export function metres(value: number | ExpressionSpecification): ExpressionSpecification {
  const at = (z: number) => {
    const k = 2 ** z / METRES_PER_PX_Z0;
    return typeof value === "number" ? value * k : (["*", value, k] as ExpressionSpecification);
  };
  return ["interpolate", ["exponential", 2], ["zoom"], 12, at(12), 22, at(22)] as ExpressionSpecification;
}

/** Per-feature carriageway width in metres. */
export const widthByClass: ExpressionSpecification = [
  "match", ["get", "class"],
  ...KINETIC_CLASSES.flatMap((c) => [c, ROAD_SPECS[c].width]),
  0,
] as unknown as ExpressionSpecification;

/** Per-feature width of one lane in metres. */
export const laneWidthByClass: ExpressionSpecification = [
  "match", ["get", "class"],
  ...KINETIC_CLASSES.flatMap((c) => [c, ROAD_SPECS[c].width / 2 / ROAD_SPECS[c].lanesPerDirection]),
  3.5,
] as unknown as ExpressionSpecification;
