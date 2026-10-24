
import fs from "node:fs/promises";
import path from "node:path";

const BASE_URL =
  "https://tiles.openfreemap.org/styles/liberty";

const response = await fetch(BASE_URL);

if (!response.ok) {
  throw new Error(`Map style татахад алдаа: ${response.status}`);
}

const original = await response.json();

const palettes = {
  day: {
    background: "#F5F5EE",
    water: "#8BBFE8",
    park: "#AEDFD5",
    residential: "#EEECE7",
    building: "#DADDD5",
    road: "#FFFFFF",
    roadBorder: "#D7DDD9",
    text: "#53657B"
  },

  night: {
    background: "#0B1628",
    water: "#153E59",
    park: "#203D42",
    residential: "#17253B",
    building: "#26354F",
    road: "#536781",
    roadBorder: "#24364B",
    text: "#C6D1E0"
  }
};

function absoluteUrl(value) {
  if (typeof value !== "string") return value;

  if (/^https?:\/\//i.test(value)) return value;

  if (value.startsWith("mapbox://")) return value;

  return new URL(
    value,
    "https://tiles.openfreemap.org/styles/liberty/"
  ).href
    .replace(/%7B/gi, "{")
    .replace(/%7D/gi, "}");
}

function createStyle(theme) {
  const colors = palettes[theme];
  const style = structuredClone(original);

  style.name = `RunUB ${theme === "day" ? "Day" : "Night"}`;
  style.center = [106.9176, 47.9189];
  style.zoom = 14;

  // Keep externally hosted resources working
  if (style.sprite) {
    style.sprite = absoluteUrl(style.sprite);
  }

  if (style.glyphs) {
    style.glyphs = absoluteUrl(style.glyphs);
  }

  for (const source of Object.values(style.sources ?? {})) {
    if (source.url) source.url = absoluteUrl(source.url);

    if (Array.isArray(source.tiles)) {
      source.tiles = source.tiles.map(absoluteUrl);
    }
  }

  for (const layer of style.layers ?? []) {
    const name = String(layer.id ?? "").toLowerCase();
    const sourceLayer = String(
      layer["source-layer"] ?? ""
    ).toLowerCase();

    const combined = `${name} ${sourceLayer}`;
    const paint = layer.paint ?? {};
    layer.paint = paint;

    if (layer.type === "background") {
      paint["background-color"] = colors.background;
      continue;
    }

    if (
      layer.type === "fill" &&
      /water|ocean|lake|river/.test(combined)
    ) {
      paint["fill-color"] = colors.water;
      continue;
    }

    if (
      layer.type === "line" &&
      /waterway|river|stream/.test(combined)
    ) {
      paint["line-color"] = colors.water;
      continue;
    }

    if (
      layer.type === "fill" &&
      /park|grass|wood|forest|landcover|landuse/.test(combined)
    ) {
      paint["fill-color"] = colors.park;
      continue;
    }

    if (
      layer.type === "fill" &&
      /residential/.test(combined)
    ) {
      paint["fill-color"] = colors.residential;
      continue;
    }

    if (
      layer.type === "fill" &&
      /building/.test(combined)
    ) {
      paint["fill-color"] = colors.building;
      continue;
    }

    if (
      layer.type === "fill-extrusion" &&
      /building/.test(combined)
    ) {
      paint["fill-extrusion-color"] = colors.building;
      continue;
    }

    if (
      layer.type === "line" &&
      /road|highway|motorway|street|bridge|tunnel/.test(combined)
    ) {
      paint["line-color"] =
        /casing|outline|border/.test(name)
          ? colors.roadBorder
          : colors.road;
      continue;
    }

    if (
      layer.type === "symbol" &&
      /road|place|settlement|label|country|city/.test(combined) &&
      paint["text-color"] !== undefined
    ) {
      paint["text-color"] = colors.text;
    }
  }

  return style;
}

const output = path.resolve("public/styles");
await fs.mkdir(output, { recursive: true });

for (const theme of ["day", "night"]) {
  const style = createStyle(theme);

  await fs.writeFile(
    path.join(output, `${theme}.json`),
    JSON.stringify(style, null, 2),
    "utf8"
  );

  console.log(`RunUB ${theme} style created`);
}

console.log("Done!");
