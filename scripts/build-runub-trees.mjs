import fs from "node:fs/promises";
import path from "node:path";
import osmtogeojson from "osmtogeojson";
import * as turf from "@turf/turf";
import RBush from "rbush";

const REGION = [106.72, 47.80, 107.14, 48.02];
const COLS = 4;
const ROWS = 3;
const MAX_TREES_CITY = 12000;
const CACHE_DIR = path.resolve("scripts/.cache-osm-trees");
const OUTPUT = path.resolve("public/data/runub-trees.geojson");
const TEMP_OUTPUT = `${OUTPUT}.tmp`;

const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

function isGreen(tags) {
  return (
    tags.natural === "wood" ||
    tags.natural === "scrub" ||
    tags.natural === "grassland" ||
    ["forest", "grass", "meadow", "orchard"].includes(tags.landuse) ||
    ["park", "garden"].includes(tags.leisure) ||
    tags.landcover === "trees"
  );
}

function isObstacle(tags) {
  return Boolean(
    tags.highway ||
      tags.building ||
      tags.waterway ||
      tags.natural === "water" ||
      ["water", "basin", "reservoir"].includes(tags.landuse) ||
      ["parking", "fountain"].includes(tags.amenity) ||
      [
        "pitch",
        "playground",
        "sports_centre",
        "swimming_pool",
      ].includes(tags.leisure) ||
      tags.place === "square" ||
      ["asphalt", "concrete", "paving_stones", "paved"].includes(tags.surface)
  );
}

function metersOfObstacle(tags) {
  if (tags.amenity === "fountain") return 14;
  if (tags.highway === "motorway" || tags.highway === "trunk") return 16;
  if (
    ["primary", "secondary", "tertiary", "residential", "service"].includes(
      tags.highway
    )
  ) {
    return 9;
  }
  if (
    ["footway", "path", "steps", "cycleway", "pedestrian"].includes(
      tags.highway
    )
  ) {
    return 5;
  }
  if (tags.highway) return 8;
  if (tags.building) return 4;
  if (
    tags.waterway ||
    tags.natural === "water" ||
    tags.landuse === "reservoir"
  ) {
    return 7;
  }
  return 5;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hash(value) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  }
  return result >>> 0;
}

function randomGenerator(seed) {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function tagsOf(feature) {
  return feature.properties?.tags ?? feature.properties ?? {};
}

function bboxPadded(feature, padding = 0) {
  const bounds = turf.bbox(feature);
  const lngPadding = padding / 74600;
  const latPadding = padding / 111320;

  return {
    minX: bounds[0] - lngPadding,
    minY: bounds[1] - latPadding,
    maxX: bounds[2] + lngPadding,
    maxY: bounds[3] + latPadding,
  };
}

function bboxFor(column, row) {
  const [west, south, east, north] = REGION;
  const width = (east - west) / COLS;
  const height = (north - south) / ROWS;

  return [
    south + height * row,
    west + width * column,
    south + height * (row + 1),
    west + width * (column + 1),
  ];
}

function makeOverpassQuery([south, west, north, east]) {
  const bounds = `(${south.toFixed(6)},${west.toFixed(6)},${north.toFixed(6)},${east.toFixed(6)})`;
  return `[out:json][timeout:150];(
    node["natural"="tree"]${bounds};
    way["natural"~"^(wood|scrub|grassland|water)$"]${bounds};
    relation["natural"~"^(wood|scrub|grassland|water)$"]${bounds};
    way["landuse"~"^(forest|grass|meadow|orchard|reservoir)$"]${bounds};
    relation["landuse"~"^(forest|grass|meadow|orchard|reservoir)$"]${bounds};
    way["landcover"="trees"]${bounds};
    way["leisure"~"^(park|garden|pitch|playground|sports_centre|swimming_pool)$"]${bounds};
    relation["leisure"~"^(park|garden|pitch|playground|sports_centre|swimming_pool)$"]${bounds};
    way["highway"]${bounds};
    way["building"]${bounds};
    way["waterway"]${bounds};
    way["amenity"~"^(parking|fountain)$"]${bounds};
    node["amenity"="fountain"]${bounds};
    way["place"="square"]${bounds};
    way["surface"~"^(asphalt|concrete|paving_stones|paved)$"]${bounds};
  );out geom;`;
}

async function readCachedTile(filename) {
  try {
    const contents = await fs.readFile(filename, "utf8");
    const saved = JSON.parse(contents);
    if (Array.isArray(saved?.elements)) return saved;
    console.warn(`   ignoring invalid cache ${filename}`);
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) {
      console.warn(`   could not read cache ${filename}: ${error.message}`);
    }
  }
  return undefined;
}

async function getTileData(column, row) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const filename = path.join(CACHE_DIR, `osm-${column}-${row}.json`);
  const cached = await readCachedTile(filename);
  if (cached) {
    console.log(`   cached region ${column}:${row}`);
    return cached;
  }

  const query = makeOverpassQuery(bboxFor(column, row));
  let lastError;

  for (const endpoint of ENDPOINTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(
          `   querying ${column}:${row} at ${new URL(endpoint).hostname} (attempt ${attempt})`
        );
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
            accept: "application/json",
            "user-agent":
              "RunUB-tree-builder/1.0 (Ulaanbaatar tree map data preparation)",
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(190000),
        });
        if (!response.ok) {
          if (response.status === 429) {
            const retryAfter = Number(response.headers.get("retry-after"));
            await sleep(Math.max(retryAfter || 30, 5) * 1000);
          }
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = await response.json();
        if (!Array.isArray(payload.elements)) {
          throw new Error("Invalid Overpass response");
        }

        await fs.writeFile(filename, JSON.stringify(payload), "utf8");
        await sleep(1200);
        return payload;
      } catch (error) {
        lastError = error;
        console.warn(`   failed ${column}:${row}: ${error.message}`);
        await sleep(1800 * attempt);
      }
    }
  }

  throw new Error(
    `OSM region ${column}:${row} could not be fetched; run the script again to reuse saved regions. Last error: ${lastError?.message}`
  );
}

function isPolygon(feature) {
  return ["Polygon", "MultiPolygon"].includes(feature.geometry?.type);
}

function isLine(feature) {
  return ["LineString", "MultiLineString"].includes(feature.geometry?.type);
}

function isPoint(feature) {
  return feature.geometry?.type === "Point";
}

function toLineParts(geometry) {
  if (geometry.type === "LineString") return [geometry.coordinates];
  if (geometry.type === "MultiLineString") return geometry.coordinates;
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

function isNearObstacle(point, index) {
  const [longitude, latitude] = point.geometry.coordinates;
  const nearby = index.search({
    minX: longitude,
    minY: latitude,
    maxX: longitude,
    maxY: latitude,
  });

  for (const { feature, pad } of nearby) {
    if (isPolygon(feature) && turf.booleanPointInPolygon(point, feature)) {
      return true;
    }
    if (isPoint(feature)) {
      if (turf.distance(point, feature, { units: "meters" }) <= pad) return true;
      continue;
    }
    if (!isLine(feature) && !isPolygon(feature)) continue;

    for (const line of toLineParts(feature.geometry)) {
      if (line.length < 2) continue;
      const distance = turf.pointToLineDistance(point, turf.lineString(line), {
        units: "meters",
      });
      if (distance <= pad) return true;
    }
  }
  return false;
}

function greenRate(tags) {
  if (tags.natural === "wood" || tags.landuse === "forest") return 170;
  if (tags.landuse === "orchard") return 200;
  if (tags.leisure === "garden" || tags.leisure === "park") return 280;
  if (tags.landuse === "grass" || tags.natural === "grassland") return 520;
  return 350;
}

async function main() {
  console.log(
    "RunUB vegetation: downloading selected real OSM features (one-time preparation)"
  );
  console.log("Region:", REGION.join(", "));

  const unique = new globalThis.Map();
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLS; column++) {
      const raw = await getTileData(column, row);
      const geojson = osmtogeojson(raw);
      for (const feature of geojson.features ?? []) {
        if (feature?.geometry && feature?.id && !unique.has(feature.id)) {
          unique.set(feature.id, feature);
        }
      }
    }
  }

  const vegetation = [];
  const obstructions = new RBush();
  const naturalTrees = [];
  let blockedFeatures = 0;

  for (const feature of unique.values()) {
    if (feature.properties?.tainted === true) continue;
    const tags = tagsOf(feature);
    if (isPolygon(feature) && isGreen(tags)) vegetation.push(feature);
    if (isPoint(feature) && tags.natural === "tree") naturalTrees.push(feature);
    if (isObstacle(tags)) {
      const padding = metersOfObstacle(tags);
      obstructions.insert({
        ...bboxPadded(feature, padding),
        feature,
        pad: padding,
      });
      blockedFeatures++;
    }
  }

  if (vegetation.length === 0 && naturalTrees.length === 0) {
    throw new Error(
      "No mapped green areas or trees were returned. Nothing generated; do not draw fake trees."
    );
  }
  console.log(
    `${vegetation.length} mapped green polygons; ${naturalTrees.length} mapped trees; ${blockedFeatures} exclusions`
  );

  const placed = new RBush();
  const result = [];
  let skippedBlocked = 0;
  let skippedSpacing = 0;
  const minimumDistanceM = 10;

  function insertTree(coordinates, featureSource) {
    if (result.length >= MAX_TREES_CITY) return false;
    const [longitude, latitude] = coordinates;
    if (
      longitude < REGION[0] ||
      longitude > REGION[2] ||
      latitude < REGION[1] ||
      latitude > REGION[3]
    ) {
      return false;
    }

    const point = turf.point([longitude, latitude]);
    if (isNearObstacle(point, obstructions)) {
      skippedBlocked++;
      return false;
    }

    const xPadding = minimumDistanceM / 74600;
    const yPadding = minimumDistanceM / 111320;
    const nearbyTrees = placed.search({
      minX: longitude - xPadding,
      maxX: longitude + xPadding,
      minY: latitude - yPadding,
      maxY: latitude + yPadding,
    });
    if (nearbyTrees.length) {
      skippedSpacing++;
      return false;
    }

    placed.insert({
      minX: longitude,
      maxX: longitude,
      minY: latitude,
      maxY: latitude,
    });
    result.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [Number(longitude.toFixed(6)), Number(latitude.toFixed(6))],
      },
      properties: { kind: "tree", source: featureSource },
    });
    return true;
  }

  for (const feature of naturalTrees) {
    insertTree(feature.geometry.coordinates, "osm-tree");
  }

  const priority = [...vegetation].sort(
    (first, second) => turf.area(first) - turf.area(second)
  );
  for (const polygon of priority) {
    if (result.length >= MAX_TREES_CITY) break;
    const tags = tagsOf(polygon);
    let area;
    let bounds;
    try {
      area = turf.area(polygon);
      bounds = turf.bbox(polygon);
    } catch {
      continue;
    }
    if (!Number.isFinite(area) || area < 150) continue;

    const target = Math.min(500, Math.ceil(area / greenRate(tags)));
    if (!target) continue;

    const random = randomGenerator(hash(String(polygon.id)));
    let added = 0;
    const maxAttempts = target * 40;
    for (
      let attempt = 0;
      attempt < maxAttempts && added < target && result.length < MAX_TREES_CITY;
      attempt++
    ) {
      const longitude = bounds[0] + (bounds[2] - bounds[0]) * random();
      const latitude = bounds[1] + (bounds[3] - bounds[1]) * random();
      const point = turf.point([longitude, latitude]);
      if (!turf.booleanPointInPolygon(point, polygon)) continue;
      if (insertTree([longitude, latitude], "osm-green-area")) added++;
    }
  }

  if (result.length < 10) {
    throw new Error(
      `Generated only ${result.length} trees. OSM area or exclusions too restrictive; inspect OSM source coverage.`
    );
  }

  const collection = { type: "FeatureCollection", features: result };
  await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
  await fs.writeFile(TEMP_OUTPUT, JSON.stringify(collection), "utf8");
  await fs.rename(TEMP_OUTPUT, OUTPUT);
  console.log(`Saved ${result.length} vetted tree coordinates to ${OUTPUT}`);
  console.log(
    `Rejected ${skippedBlocked} placements near roads, buildings, paved areas, water or fountains; ${skippedSpacing} overlapping placements`
  );
  console.log(
    "If regions are incomplete in OSM, review and repair real green-area outlines; never use giant fake park rectangles."
  );
}

main().catch((error) => {
  console.error("\nBUILD FAILED:", error);
  process.exitCode = 1;
});
