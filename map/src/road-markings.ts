import type { ExpressionSpecification, FilterSpecification, LineLayerSpecification, Map } from "maplibre-gl";
import { KINETIC_CLASSES, ROAD_SPECS, metres } from "./traffic/road-spec";

/**
 * "Kinetic" streets: from zoom ~15 the city's roads gain a true-to-scale carriageway with kerbs,
 * edge lines, lane dividers and a double centre line, so traffic can drive in real lanes.
 * Added at runtime above the base road layers (whose widths and filters stay untouched) and
 * below buildings and labels. Further out the familiar base roads stay as they are.
 */

const PREFIX = "runub-road-";

type E = ExpressionSpecification;
const lines: E = ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false];
const surface: E = ["all", lines, ["!=", ["get", "brunnel"], "tunnel"]];
const oneway: E = ["!=", ["coalesce", ["get", "oneway"], 0], 0];
const twoWay: E = ["==", ["coalesce", ["get", "oneway"], 0], 0];
const all = (...parts: E[]): FilterSpecification => ["all", ...parts] as FilterSpecification;

/**
 * Streets with the same cross-section share one set of layers, so every width below is a plain
 * zoom expression. MapLibre then recomputes it on every frame: roads grow exactly with the map
 * while zooming. (A width that depends on the road class is only evaluated per tile zoom and
 * stops growing until new tiles arrive, which made roads and dashes jump and stretch.)
 * A one-way feature is one half of a divided road, so it gets half the carriageway.
 */
interface Group { key: string; classes: string[]; width: number; lanesPerDirection: number }
const GROUPS: Group[] = [];
for (const c of KINETIC_CLASSES) {
  const spec = ROAD_SPECS[c];
  const key = `${spec.width}-${spec.lanesPerDirection}`;
  const group = GROUPS.find((g) => g.key === key);
  if (group) group.classes.push(c);
  else GROUPS.push({ key, classes: [c], width: spec.width, lanesPerDirection: spec.lanesPerDirection });
}
const inGroup = (g: Group): E => ["match", ["get", "class"], g.classes, true, false];

/** Painted lines are true to scale (0.35 m): 3 m dashes with 5 m gaps on the ground. */
const stripe: ExpressionSpecification = metres(0.35);
const dash: number[] = [9, 15];
const fade = (from: number, to: number, max = 1): ExpressionSpecification =>
  ["interpolate", ["linear"], ["zoom"], from, 0, to, max];

interface Palette { curb: string; asphalt: string; edge: string; lane: string; median: string; glow: number }
const PALETTES: Record<"day" | "night", Palette> = {
  // Neon Day: dark asphalt with white paint stays readable on the pale city in sunlight.
  day: { curb: "#C9D4DE", asphalt: "#4E5B6B", edge: "#F4F8FB", lane: "#FFFFFF", median: "#E9B949", glow: 0 },
  // Neon Night: deep asphalt, cyan lane light and the palette's gold centre line, softly glowing.
  night: { curb: "#33445A", asphalt: "#121B28", edge: "#B9CCDD", lane: "#A9F1FF", median: "#F5CB74", glow: 0.8 },
};

function layers(p: Palette): LineLayerSpecification[] {
  const base = { type: "line" as const, source: "openmaptiles", "source-layer": "transportation", minzoom: 14.5 };
  const round = { "line-cap": "round" as const, "line-join": "round" as const };
  const curbs: LineLayerSpecification[] = [];
  const asphalt: LineLayerSpecification[] = [];
  const paint: LineLayerSpecification[] = [];
  for (const g of GROUPS) {
    for (const [dir, filter, w] of [["2", twoWay, g.width], ["1", oneway, g.width / 2]] as const) {
      const where = all(surface, inGroup(g), filter);
      curbs.push({ ...base, minzoom: 14.6, id: `${PREFIX}curb-${g.key}-${dir}`, filter: where, layout: round, paint: {
        "line-color": p.curb, "line-width": metres(w + 1.2), "line-opacity": fade(14.6, 15.4) } });
      asphalt.push({ ...base, minzoom: 14.6, id: `${PREFIX}asphalt-${g.key}-${dir}`, filter: where, layout: round, paint: {
        "line-color": p.asphalt, "line-width": metres(w), "line-opacity": fade(14.6, 15.4) } });
      // Two edge lines just inside the kerbs (a line with a gap draws both sides).
      paint.push({ ...base, minzoom: 15.8, id: `${PREFIX}edge-${g.key}-${dir}`, filter: where, layout: { "line-join": "round" }, paint: {
        "line-color": p.edge, "line-width": stripe, "line-gap-width": metres(w - 1), "line-opacity": fade(15.8, 16.6, 0.7) } });
    }
    const lane = g.width / 2 / g.lanesPerDirection;
    const two = all(surface, inGroup(g), twoWay);
    const one = all(surface, inGroup(g), oneway);
    if (g.lanesPerDirection > 1) {
      // Dashed dividers between lanes going the same way, and a double gold line between directions.
      paint.push({ ...base, minzoom: 15.8, id: `${PREFIX}lanes-${g.key}`, filter: two, layout: { "line-join": "round" }, paint: {
        "line-color": p.lane, "line-width": stripe, "line-gap-width": metres(lane * 2), "line-dasharray": dash,
        "line-blur": p.glow, "line-opacity": fade(15.8, 16.6, 0.9) } });
      paint.push({ ...base, minzoom: 15.8, id: `${PREFIX}median-${g.key}`, filter: two, layout: { "line-join": "round" }, paint: {
        "line-color": p.median, "line-width": stripe, "line-gap-width": metres(0.3),
        "line-blur": p.glow * 0.6, "line-opacity": fade(15.8, 16.6, 0.95) } });
      // One carriageway of a divided road: a dashed divider between its lanes.
      paint.push({ ...base, minzoom: 15.8, id: `${PREFIX}oneway-${g.key}`, filter: one, layout: { "line-join": "round" }, paint: {
        "line-color": p.lane, "line-width": stripe, "line-dasharray": dash,
        "line-blur": p.glow, "line-opacity": fade(15.8, 16.6, 0.9) } });
    } else {
      // Two-lane street: a single dashed centre line.
      paint.push({ ...base, minzoom: 15.8, id: `${PREFIX}centre-${g.key}`, filter: two, layout: { "line-join": "round" }, paint: {
        "line-color": p.median, "line-width": stripe, "line-dasharray": dash,
        "line-blur": p.glow * 0.6, "line-opacity": fade(15.8, 16.6, 0.85) } });
    }
  }
  // All kerbs first, then all asphalt: crossing streets merge into one surface.
  return [...curbs, ...asphalt, ...paint];
}

export const KINETIC_ROAD_LAYERS = layers(PALETTES.day).map((l) => l.id);

/** Adds the kinetic road layers once per style (idempotent), below buildings and labels. */
export function installKineticRoads(map: Map, night: boolean): void {
  if (!map.getSource("openmaptiles")) return;
  const style = map.getStyle().layers;
  const before = map.getLayer("runub-building-shadow") ? "runub-building-shadow"
    : style.find((l) => l.type === "symbol")?.id;
  for (const layer of layers(PALETTES[night ? "night" : "day"])) {
    if (!map.getLayer(layer.id)) map.addLayer(layer, before);
  }
}

/** Repaints the kinetic roads for Neon Day or Neon Night in place (no tiles reload). */
export function applyKineticRoadTheme(map: Map, night: boolean): void {
  for (const layer of layers(PALETTES[night ? "night" : "day"])) {
    if (!map.getLayer(layer.id)) continue;
    for (const [property, value] of Object.entries(layer.paint ?? {})) {
      if (property.endsWith("-color") || property === "line-blur") {
        map.setPaintProperty(layer.id, property as never, value as never);
      }
    }
  }
}

export function setKineticRoadsVisible(map: Map, visible: boolean): void {
  for (const id of KINETIC_ROAD_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}
