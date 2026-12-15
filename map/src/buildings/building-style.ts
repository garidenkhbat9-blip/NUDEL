import type { ExpressionSpecification } from "maplibre-gl";
import { ENVIRONMENT_THEMES, type EnvironmentKey } from "../environment-theme.ts";

export type BuildingTheme = EnvironmentKey;
export type BuildingTier = "low" | "mid" | "high";

export function buildingTier(properties: Record<string, unknown>): BuildingTier {
  const height = buildingHeight(properties) - buildingBase(properties);
  return height < 12 ? "low" : height < 45 ? "mid" : "high";
}

export function buildingTierExpression(): ExpressionSpecification {
  return ["step", ["-", buildingHeightExpression(), buildingBaseExpression()], "low", 12, "mid", 45, "high"];
}

const SEED_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz/_-";
const SEED_WEIGHTS = [1, 37, 101, 251, 509, 1021];

// Numeric OSM IDs use their value; string IDs get a small reproducible hash.
// Features without IDs still have a deterministic height/use-based treatment.
export function buildingSeed(properties: Record<string, unknown>, id?: unknown): number {
  const value = id ?? properties.osm_id ?? properties.id;
  const text = String(value ?? "").toLowerCase();
  if (value !== undefined && value !== null && Number.isFinite(Number(value))) return Math.abs(Number(value));
  if (!text) return buildingHeight(properties) * 17 + buildingBase(properties) * 7
    + String(properties.building ?? properties.class ?? "").length * 13;
  return SEED_WEIGHTS.reduce((sum, weight, index) => {
    const char = text.slice(-6).slice(index, index + 1);
    return sum + (SEED_ALPHABET.indexOf(char) + 1) * weight;
  }, 0);
}

export function buildingVariant(properties: Record<string, unknown>, id?: unknown): number {
  return Math.floor(buildingSeed(properties, id)) % 3;
}

export function buildingSeedExpression(): ExpressionSpecification {
  const id: ExpressionSpecification = ["downcase", ["to-string", ["case",
    ["in", ["typeof", ["id"]], ["literal", ["number", "string"]]], ["id"],
    ["coalesce", ["get", "osm_id"], ["get", "id"], ""]]]];
  const fallback: ExpressionSpecification = ["+", ["*", buildingHeightExpression(), 17],
    ["*", buildingBaseExpression(), 7], ["*", ["length", ["to-string", ["coalesce", ["get", "building"], ["get", "class"], ""]]], 13]];
  const hash = ["+", ...SEED_WEIGHTS.map((weight, index) =>
    ["*", ["+", ["index-of", ["slice", ["slice", ["var", "building_id"], -6], index, index + 1], SEED_ALPHABET], 1], weight])];
  return ["let", "building_id", id, ["floor", ["abs", ["case", ["==", ["var", "building_id"], ""], fallback,
    ["to-number", ["var", "building_id"], hash]]]]] as ExpressionSpecification;
}

export function buildingVariantExpression(): ExpressionSpecification {
  return ["%", buildingSeedExpression(), 3];
}

function shade(color: string, delta: number): string {
  return "#" + [1, 3, 5].map(i => Math.max(0, Math.min(255, parseInt(color.slice(i, i + 2), 16) + delta))
    .toString(16).padStart(2, "0")).join("");
}

// Compatibility view, derived from the environment source of truth.
export const BUILDING_PALETTES = Object.fromEntries(Object.entries(ENVIRONMENT_THEMES)
  .map(([key, theme]) => [key, theme.families.map(family => family.facade)])) as Record<BuildingTheme, string[]>;

// Controlled architectural mixes rather than unrelated per-building hues.
// Broad warm low-rise neighborhoods, varied apartment blocks, cooler towers.
const FAMILY_SLOTS = {
  low: [0, 5, 1, 3, 0, 4], mid: [0, 3, 1, 5, 2, 4],
  high: [2, 2, 3, 2, 4, 0], industrial: [5, 2, 5, 3, 0, 2],
} as const;

export function buildingFamilyExpression(key: BuildingTheme = 'normal-night'): ExpressionSpecification {
  const slots = ENVIRONMENT_THEMES[key].familySlots;
  if (slots) {
    const first: ExpressionSpecification = ["%", ["*", ["%", buildingSeedExpression(), 1000003], 48271], 2147483647];
    const towerSlots = ENVIRONMENT_THEMES[key].towerFamilySlots ?? slots;
    return ["let", "material_slots", ["case", ["==", buildingTierExpression(), "high"],
      ["literal", towerSlots], ["literal", slots]],
      ["at", ["floor", ["*", ["/", ["%", ["*", first, 48271], 2147483647], 2147483647],
        ["length", ["var", "material_slots"]]]], ["var", "material_slots"]]];
  }
  return ["at", ["%", buildingSeedExpression(), 6],
    ["case", ["in", ["downcase", ["to-string", ["coalesce", ["get", "building"], ["get", "class"], ""]]],
      ["literal", ["industrial", "warehouse"]]], ["literal", FAMILY_SLOTS.industrial],
      ["match", buildingTierExpression(), "low", ["literal", FAMILY_SLOTS.low],
        "mid", ["literal", FAMILY_SLOTS.mid], ["literal", FAMILY_SLOTS.high]]]];
}

export function roofColorExpression(key: BuildingTheme): ExpressionSpecification {
  return materialColorExpression(key, "roof");
}

export function roofCapHeightExpression(): ExpressionSpecification {
  return ["+", buildingHeightExpression(), 0.18];
}

export function materialIndex(properties: Record<string, unknown>, id?: unknown, key: BuildingTheme = 'normal-night'): number {
  const theme = ENVIRONMENT_THEMES[key];
  const weightedSlots = buildingTier(properties) === 'high'
    ? theme.towerFamilySlots ?? theme.familySlots : theme.familySlots;
  if (weightedSlots) {
    // Mix IDs before assigning slots so nearby/sequential OSM IDs and their last
    // digit do not dictate neighborhood stripes. Two rounds also decorrelate
    // even/regularly spaced IDs. All products stay exact below 2^53 in JS/MapLibre.
    const first = ((Math.floor(buildingSeed(properties, id)) % 1000003) * 48271) % 2147483647;
    const mixed = (first * 48271) % 2147483647;
    // Scale the full hash range; low-bit modulo biases finer 100-slot mixes.
    return weightedSlots[Math.floor(mixed / 2147483647 * weightedSlots.length)];
  }
  const type = String(properties.building ?? properties.class ?? "").toLowerCase();
  const slots = FAMILY_SLOTS[["industrial", "warehouse"].includes(type) ? "industrial" : buildingTier(properties)];
  return slots[Math.floor(buildingSeed(properties, id)) % slots.length];
}

export function buildingBase(properties: Record<string, unknown>): number {
  return Math.max(0, Math.min(237, positive(properties.render_min_height)
    ?? positive(properties.min_height) ?? 0));
}

function positive(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

export function buildingHeight(properties: Record<string, unknown>): number {
  const levels = positive(properties["building:levels"]);
  return Math.max(buildingBase(properties) + 3, Math.min(240,
    positive(properties.render_height) ?? positive(properties.height)
    ?? (levels === undefined ? 8 : levels * 3.1)));
}

function positiveExpression(property: string, fallback: number | ExpressionSpecification): ExpressionSpecification {
  return ["case", [">", ["to-number", ["get", property], 0], 0],
    ["to-number", ["get", property], 0], fallback];
}

export function buildingBaseExpression(): ExpressionSpecification {
  return ["min", 237, positiveExpression("render_min_height",
    positiveExpression("min_height", 0))];
}

// No feature-state dependency: custom rendering can never shorten the base city.
export function buildingHeightExpression(): ExpressionSpecification {
  return ["max", ["+", buildingBaseExpression(), 3], ["min", 240,
    positiveExpression("render_height", positiveExpression("height",
      ["case", [">", ["to-number", ["get", "building:levels"], 0], 0],
        ["*", ["to-number", ["get", "building:levels"], 0], 3.1], 8]))]];
}

export function buildingMaterialColor(key: BuildingTheme, properties: Record<string, unknown>, id?: unknown): string {
  return shade(ENVIRONMENT_THEMES[key].families[materialIndex(properties, id, key)].facade, (buildingVariant(properties, id) - 1) * 6);
}

export function buildingColorExpression(key: BuildingTheme): ExpressionSpecification {
  return materialColorExpression(key, "facade");
}

function materialColorExpression(key: BuildingTheme, surface: "facade" | "roof"): ExpressionSpecification {
  const colors = (delta: number): ExpressionSpecification => ["at", ["var", "family"],
    ["literal", ENVIRONMENT_THEMES[key].families.map(family => shade(family[surface], delta))]];
  // MapLibre converts the selected sRGB string to a color in the paint context.
  return ["let", "family", buildingFamilyExpression(key),
    ["to-color", ["match", buildingVariantExpression(), 0, colors(-6), 1, colors(0), colors(6)]]];
}
