import { setTheme } from "maplibre-landmarks";
import type {
  AllPaintProperties,
  ExpressionSpecification,
  FilterSpecification,
} from "maplibre-gl";
import {
  Map,
  Marker,
  NavigationControl,
  GeoJSONSource,
  setWorkerUrl,
} from "maplibre-gl";

import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { applyRunUBTrees } from "./runub-trees";
import { BuildingArchitectureLayer } from "./buildings/building-architecture";

import {
  latLngToCell,
  cellToBoundary,
  cellToLatLng,
  gridDisk,
} from "h3-js";

import type { FeatureCollection, Polygon } from "geojson";

setWorkerUrl(workerUrl);

// ---------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------

type VisualMode = "normal" | "neon";
type TimeMode = "auto" | "day" | "night";
type Phase = "day" | "night";
type ThemeKey = `${VisualMode}-${Phase}`;
type Territory = "owned" | "enemy" | "neutral";

const UB_CENTER: [number, number] = [106.9176, 47.9189];

const STYLES: Record<Phase, string> = {
  day: "/styles/day.json",
  night: "/styles/night.json",
};

const THEMES = {
  "normal-day": {
    background: "#eef3f1",
    road: "#ffffff",
    roadGlow: "#d9e1e8",
    building: "#d8c3a0",
    park: "#cfe8d6",
    water: "#9fd0ff",
    label: "#4e6278",
    sky: "#d9f0ff",
    fog: "#f7fbff",
  },
  "normal-night": {
    background: "#08111f",
    road: "#b9d7ff",
    roadGlow: "#5f88c7",
    building: "#3a312c",
    park: "#0f2e24",
    water: "#0a2744",
    label: "#d9e8ff",
    sky: "#06101c",
    fog: "#0a1220",
  },
  "neon-day": {
    background: "#f4fbff",
    road: "#9be7ff",
    roadGlow: "#4bc8ff",
    building: "#bca7ff",
    park: "#a6f5c3",
    water: "#7edcff",
    label: "#2f4f76",
    sky: "#dff7ff",
    fog: "#eefcff",
  },
  "neon-night": {
    background: "#050b16",
    road: "#d3f3ff",
    roadGlow: "#49cfff",
    building: "#4a3659",
    park: "#103828",
    water: "#0b2f4f",
    label: "#f2fbff",
    sky: "#050a13",
    fog: "#09111d",
  },
} as const;

const storedChoice = <T extends string>(
  key: string,
  values: readonly T[],
  fallback: T
): T => {
  const value = localStorage.getItem(key);
  return values.find((choice) => choice === value) ?? fallback;
};

const H3_RESOLUTION = 10;

function getUlaanbaatarHour(): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ulaanbaatar",
    hour: "2-digit",
    hourCycle: "h23",
  });

  return Number(formatter.format(new Date()));
}

function getAutoPhase(): Phase {
  const hour = getUlaanbaatarHour();
  return hour >= 7 && hour < 19 ? "day" : "night";
}

let visualMode = storedChoice("runub-visual", ["normal", "neon"] as const, "normal");
let timeMode: TimeMode = storedChoice(
  "runub-time",
  ["auto", "day", "night"] as const,
  "auto"
);

function getEffectivePhase(): Phase {
  return timeMode === "auto" ? getAutoPhase() : timeMode;
}

function getThemeKey(): ThemeKey {
  return `${visualMode}-${getEffectivePhase()}`;
}

let phase = getEffectivePhase();
let appliedThemeKey = getThemeKey();
let show3D = true;
let showHex = true;
let architectureLayer: BuildingArchitectureLayer | undefined;

const centerCell = latLngToCell(
  UB_CENTER[1],
  UB_CENTER[0],
  H3_RESOLUTION
);

// A small demo area around Sukhbaatar Square.
const cells = gridDisk(centerCell, 2);

const territory = new globalThis.Map<string, Territory>();

cells.forEach((cell, index) => {
  territory.set(
    cell,
    index < 4 ? "owned" : index > cells.length - 4 ? "enemy" : "neutral"
  );
});

let capturedCount = 0;

// ---------------------------------------------------
// 2. HTML
// ---------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App container not found");
}

app.innerHTML = `
  <div id="map"></div>

  <div class="toolbar">
    <div class="brand">
      <strong>Run<span>UB</span></strong>
      <small>EXPLORE · RUN · CLAIM</small>
    </div>

    <div class="buttons">
      <button id="toggle3d">3D: ON</button>
      <button id="toggleHex">Hex: ON</button>
      <div class="setting-group" role="group" aria-label="Visual style">
        <span>Style</span>
        <button id="visual-normal" type="button">Normal</button>
        <button id="visual-neon" type="button">Neon</button>
      </div>
      <div class="setting-group" role="group" aria-label="Time of day">
        <span>Time</span>
        <button id="time-auto" type="button">Auto</button>
        <button id="time-day" type="button">Day</button>
        <button id="time-night" type="button">Night</button>
      </div>
      <button id="home">⌖ Center</button>
    </div>
  </div>

  <div class="game-panel">
    <div class="game-panel-title">RUNUB TERRITORY</div>

    <div class="stats">
      <div>
        <strong id="ownedCount">0</strong>
        <small>My tiles</small>
      </div>
      <div>
        <strong id="captureCount">0</strong>
        <small>Captured</small>
      </div>
    </div>

    <p>Hexagon дээр дарж туршилтаар газар эзэл.</p>
  </div>

  <div id="status">Газрын зураг ачаалж байна...</div>
`;

// ---------------------------------------------------
// 3. MAP INITIALIZATION
// ---------------------------------------------------

const mapInitializationStarted = performance.now();
const map = new Map({
  container: "map",
  style: STYLES[phase],
  center: UB_CENTER,
  zoom: 16,
  pitch: 58,
  bearing: -15,
  canvasContextAttributes: { antialias: true },
});

let firstBuildingTileRecorded = false;
map.on("sourcedata", (event) => {
  if (
    import.meta.env.DEV
    && !firstBuildingTileRecorded
    && event.sourceId === "openmaptiles"
    && event.sourceDataType === "content"
  ) {
    firstBuildingTileRecorded = true;
    console.info(
      "[RunUB first building tile]",
      `${Math.round(performance.now() - mapInitializationStarted)}ms`
    );
  }
});

map.addControl(new NavigationControl(), "bottom-right");

// ---------------------------------------------------
// 4. GAME STYLE 3D BUILDINGS
// ---------------------------------------------------

function removeBuildingLayers() {
  const ids = [
    "runub-building-shadow",
    "runub-building-base",
    "runub-building-tall",
    "runub-building-outline",
  ];

  for (const id of ids) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  if (map.getLayer("building-3d")) {
    map.setLayoutProperty("building-3d", "visibility", "none");
  }
}

function safePaint<K extends keyof AllPaintProperties>(
  layerId: string,
  property: K,
  value: AllPaintProperties[K]
) {
  if (map.getLayer(layerId)) {
    map.setPaintProperty(layerId, property, value);
  }
}

function buildingHeightExpression(): ExpressionSpecification {
  return [
    "coalesce",
    ["feature-state", "runubHeight"],
    ["to-number", ["get", "render_height"]],
    ["to-number", ["get", "height"]],
    ["*", ["to-number", ["get", "building:levels"]], 3.1],
    8,
  ];
}

function buildingHeightFilterExpression(): ExpressionSpecification {
  return [
    "coalesce",
    ["to-number", ["get", "render_height"]],
    ["to-number", ["get", "height"]],
    ["*", ["to-number", ["get", "building:levels"]], 3.1],
    8,
  ];
}

function buildingOpacityExpression(): ExpressionSpecification {
  return ["literal", 0.9];
}

function buildingColorExpression(key: ThemeKey): ExpressionSpecification {
  const palettes: Record<ThemeKey, readonly [string, string, string, string, string]> = {
    "normal-day": ["#e7dac4", "#cadbd9", "#d6c7e4", "#e7cfa6", "#c8d4cc"],
    "normal-night": ["#536274", "#455c69", "#514762", "#74604a", "#45504d"],
    "neon-day": ["#e4d9ff", "#b6ddea", "#c6b1ff", "#d4b1e2", "#a9d6cf"],
    "neon-night": ["#52628f", "#426087", "#664d85", "#865896", "#355e62"],
  };
  const [home, apartment, commercial, civic, industrial] = palettes[key];

  return [
    "match",
    ["coalesce", ["get", "building"], ["get", "class"]],
    "house", home,
    "detached", home,
    "apartments", apartment,
    "residential", apartment,
    "housing", apartment,
    "office", commercial,
    "commercial", commercial,
    "retail", commercial,
    "service", commercial,
    "civic", civic,
    "public", civic,
    "education", civic,
    "religious", civic,
    "government", civic,
    "industrial", industrial,
    "warehouse", industrial,
    THEMES[key].building,
  ];
}

function applyBasemapTheme() {
  const key = getThemeKey();
  const theme = THEMES[key];
  const neon = visualMode === "neon";
  const night = phase === "night";

  for (const layer of map.getStyle().layers ?? []) {
    const id = layer.id.toLowerCase();
    if (layer.type === "background" && id === "background") {
      safePaint(layer.id, "background-color", theme.background);
    } else if (layer.type === "fill") {
      if (id === "runub-building-shadow") {
        safePaint(layer.id, "fill-color", night ? "rgba(0, 0, 0, 0.28)" : "rgba(90, 70, 40, 0.18)");
        safePaint(layer.id, "fill-opacity", night ? 0.5 : 0.35);
      } else if (id.includes("park") || id.includes("landcover_wood") || id.includes("landcover_grass")) {
        safePaint(layer.id, "fill-color", theme.park);
      } else if (id.includes("water")) {
        safePaint(layer.id, "fill-color", theme.water);
      } else if (id === "building") {
        safePaint(layer.id, "fill-color", theme.building);
      }
    } else if (layer.type === "line") {
      if (id === "runub-building-outline") {
        safePaint(layer.id, "line-color", neon ? theme.roadGlow : theme.label);
        safePaint(layer.id, "line-opacity", neon ? 0.9 : 0.55);
      } else if (id.startsWith("road_") || id.startsWith("road-")) {
        const isCasing = id.includes("casing");
        safePaint(layer.id, "line-color", isCasing ? theme.roadGlow : theme.road);
        safePaint(layer.id, "line-opacity", isCasing && neon ? 0.9 : isCasing ? 0.45 : 1);
        if (id.includes("major")) {
          safePaint(layer.id, "line-blur", neon ? 0.6 : 0.15);
        }
      } else if (id.startsWith("waterway_")) {
        safePaint(layer.id, "line-color", theme.water);
      }
    } else if (layer.type === "symbol" && layer.layout?.["text-field"] !== undefined) {
      safePaint(layer.id, "text-color", theme.label);
    }

    if (layer.type === "fill-extrusion" && id.startsWith("runub-building-")) {
      safePaint(layer.id, "fill-extrusion-color", buildingColorExpression(key));
      safePaint(layer.id, "fill-extrusion-opacity", buildingOpacityExpression());
    }
  }

  map.setSky({
    "sky-color": theme.sky,
    "horizon-color": theme.fog,
    "fog-color": theme.fog,
    "fog-ground-blend": 0.5,
    "horizon-fog-blend": 0.8,
  });
  map.setLight({
    anchor: "viewport",
    color: night ? "#8ecbff" : "#ffffff",
    intensity: neon ? 0.55 : 0.35,
    position: [1.15, 210, night ? 35 : 50],
  });
  architectureLayer?.setPalette({ visualMode, phase });

  updateThemeControls();
}

function updateThemeControls() {
  document.documentElement.dataset.visualMode = visualMode;
  document.documentElement.dataset.timeMode = timeMode;
  document.querySelector("#visual-normal")?.classList.toggle("active", visualMode === "normal");
  document.querySelector("#visual-neon")?.classList.toggle("active", visualMode === "neon");
  document.querySelector("#time-auto")?.classList.toggle("active", timeMode === "auto");
  document.querySelector("#time-day")?.classList.toggle("active", timeMode === "day");
  document.querySelector("#time-night")?.classList.toggle("active", timeMode === "night");
}

function addGameBuildings() {
  if (!show3D) return;
  if (!map.getSource("openmaptiles")) return;

  removeArchitectureLayer();
  removeBuildingLayers();
  const theme = THEMES[getThemeKey()];
  const outlineColor = visualMode === "neon" ? theme.roadGlow : theme.label;
  const shadowColor = phase === "night"
    ? "rgba(0, 0, 0, 0.28)"
    : "rgba(90, 70, 40, 0.18)";

  const layers = map.getStyle().layers;
  const firstLabelLayer = layers.find((l) => l.type === "symbol");

  // 1. shadow
  map.addLayer(
    {
      id: "runub-building-shadow",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-color": shadowColor,
        "fill-opacity": phase === "day" ? 0.35 : 0.5,
        "fill-translate": [3, 3],
      },
    },
    firstLabelLayer?.id
  );

  // 2. normal buildings
  map.addLayer(
    {
      id: "runub-building-base",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      layout: {
        "fill-extrusion-rounded-corner-distance": 1.1,
      },
      filter: [
        "<",
        buildingHeightFilterExpression(),
        20,
      ] as FilterSpecification,
      paint: {
        "fill-extrusion-color": buildingColorExpression(getThemeKey()),
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, ["*", buildingHeightExpression(), 0.35],
          14, ["*", buildingHeightExpression(), 0.55],
          15, ["*", buildingHeightExpression(), 0.78],
          16, buildingHeightExpression(),
        ] as ExpressionSpecification,
        "fill-extrusion-base": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, 0,
          14, ["*", ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0], 0.35],
          15, ["*", ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0], 0.7],
          16, ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0],
        ] as ExpressionSpecification,
        "fill-extrusion-opacity": buildingOpacityExpression(),
        "fill-extrusion-vertical-gradient": true,
      },
    },
    firstLabelLayer?.id
  );

  // 3. tall buildings
  map.addLayer(
    {
      id: "runub-building-tall",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      layout: {
        "fill-extrusion-rounded-corner-distance": 1.2,
      },
      filter: [
        ">=",
        buildingHeightFilterExpression(),
        20,
      ] as FilterSpecification,
      paint: {
        "fill-extrusion-color": buildingColorExpression(getThemeKey()),
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, ["*", buildingHeightExpression(), 0.35],
          14, ["*", buildingHeightExpression(), 0.55],
          15, ["*", buildingHeightExpression(), 0.78],
          16, buildingHeightExpression(),
        ] as ExpressionSpecification,
        "fill-extrusion-base": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, 0,
          14, ["*", ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0], 0.35],
          15, ["*", ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0], 0.7],
          16, ["coalesce", ["to-number", ["get", "render_min_height"]], ["to-number", ["get", "min_height"]], 0],
        ] as ExpressionSpecification,
        "fill-extrusion-opacity": buildingOpacityExpression(),
        "fill-extrusion-vertical-gradient": true,
      },
    },
    firstLabelLayer?.id
  );

  // 4. outline
  map.addLayer(
    {
      id: "runub-building-outline",
      type: "line",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "line-color": outlineColor,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          15, 0.5,
          17, 1.2
        ],
        "line-opacity": visualMode === "neon" ? 0.9 : 0.55,
      },
    },
    firstLabelLayer?.id
  );

  addArchitectureLayer();
}

function addArchitectureLayer() {
  if (!show3D || map.getLayer("runub-architecture")) return;

  const layer = new BuildingArchitectureLayer({ visualMode, phase });
  const firstLabel = map
    .getStyle()
    .layers
    .find((styleLayer) => styleLayer.type === "symbol" && styleLayer.layout?.["text-field"])
    ?.id;
  map.addLayer(layer, firstLabel);
  architectureLayer = layer;
}

function removeArchitectureLayer() {
  if (map.getLayer("runub-architecture")) {
    map.removeLayer("runub-architecture");
  }
  architectureLayer = undefined;
}

function setBuildingVisibility(visible: boolean) {
  const visibility = visible ? "visible" : "none";
  for (const id of [
    "runub-building-shadow",
    "runub-building-base",
    "runub-building-tall",
    "runub-building-outline",
    "runub-architecture",
  ]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visibility);
  }
}

// ---------------------------------------------------
// 5. H3 HEXAGON GEOJSON
// ---------------------------------------------------

function createHexGeoJSON(): FeatureCollection<Polygon> {
  return {
    type: "FeatureCollection",

    features: cells.map((cell) => {
      // H3 returns [latitude, longitude].
      // GeoJSON requires [longitude, latitude].
      const boundary = cellToBoundary(cell).map(
        ([lat, lng]) => [lng, lat]
      );

      boundary.push([...boundary[0]]);

      return {
        type: "Feature" as const,
        properties: {
          cell,
          owner: territory.get(cell) ?? "neutral",
        },
        geometry: {
          type: "Polygon" as const,
          coordinates: [boundary],
        },
      };
    }),
  };
}

function addHexagons() {
  if (!showHex) return;

  if (!map.getSource("runub-hex")) {
    map.addSource("runub-hex", {
      type: "geojson",
      data: createHexGeoJSON(),
    });
  }

  if (!map.getLayer("runub-hex-fill")) {
    map.addLayer({
      id: "runub-hex-fill",
      type: "fill",
      source: "runub-hex",
      paint: {
        "fill-color": [
          "match",
          ["get", "owner"],
          "owned", "#30C9F4",
          "enemy", "#FFB16A",
          "#94A3B8",
        ],
        "fill-opacity": [
          "match",
          ["get", "owner"],
          "owned", 0.42,
          "enemy", 0.38,
          0.08,
        ],
      },
    });
  }

  if (!map.getLayer("runub-hex-outline")) {
    map.addLayer({
      id: "runub-hex-outline",
      type: "line",
      source: "runub-hex",
      paint: {
        "line-color": [
          "match",
          ["get", "owner"],
          "owned", "#11BDFC",
          "enemy", "#F5A35A",
          phase === "day" ? "#8495A3" : "#5A789A",
        ],
        "line-width": [
          "match",
          ["get", "owner"],
          "neutral", 1,
          2.5,
        ],
        "line-opacity": 0.9,
      },
    });
  }
}

function updateTerritories() {
  const source = map.getSource("runub-hex") as
    | GeoJSONSource
    | undefined;

  source?.setData(createHexGeoJSON());

  const owned = [...territory.values()].filter(
    (value) => value === "owned"
  ).length;

  const ownedElement = document.querySelector("#ownedCount");
  const captureElement = document.querySelector("#captureCount");

  if (ownedElement) ownedElement.textContent = String(owned);
  if (captureElement) {
    captureElement.textContent = String(capturedCount);
  }
}

// ---------------------------------------------------
// 6. PIXEL RUNNER
// ---------------------------------------------------

const runnerElement = document.createElement("div");
runnerElement.className = "pixel-runner";

runnerElement.innerHTML = `
  <div class="runner-label">YOU</div>

  <svg
    viewBox="0 0 32 38"
    width="55"
    height="65"
    xmlns="http://www.w3.org/2000/svg"
  >
    <!-- hair -->
    <rect x="10" y="3" width="13" height="5" fill="#293047"/>
    <rect x="7" y="8" width="18" height="5" fill="#293047"/>

    <!-- headband -->
    <rect x="7" y="9" width="18" height="3" fill="#42D5FF"/>

    <!-- face -->
    <rect x="10" y="12" width="14" height="9" fill="#F5B989"/>
    <rect x="20" y="15" width="2" height="2" fill="#19243C"/>

    <!-- shirt -->
    <rect x="10" y="21" width="13" height="8" fill="#339EED"/>
    <rect x="13" y="22" width="7" height="3" fill="#F4FCFF"/>

    <!-- arms -->
    <rect x="5" y="23" width="6" height="4" fill="#F5B989"/>
    <rect x="23" y="20" width="5" height="4" fill="#F5B989"/>

    <!-- shorts -->
    <rect x="12" y="29" width="11" height="4" fill="#263651"/>

    <!-- legs -->
    <rect x="8" y="32" width="7" height="4" fill="#263651"/>
    <rect x="20" y="32" width="7" height="4" fill="#263651"/>

    <!-- shoes -->
    <rect x="5" y="35" width="10" height="3" fill="#E6FDFF"/>
    <rect x="20" y="35" width="10" height="3" fill="#E6FDFF"/>
  </svg>
`;

const runner = new Marker({
  element: runnerElement,
  anchor: "bottom",
})
  .setLngLat(UB_CENTER)
  .addTo(map);

// ---------------------------------------------------
// 7. CAPTURE DEMO
// ---------------------------------------------------

map.on("click", "runub-hex-fill", (event) => {
  const feature = event.features?.[0];
  const cell = feature?.properties?.cell;

  if (typeof cell !== "string") return;

  const [lat, lng] = cellToLatLng(cell);

  runner.setLngLat([lng, lat]);

  if (territory.get(cell) !== "owned") {
    territory.set(cell, "owned");
    capturedCount++;
    updateTerritories();
  }

  showStatus("Шинэ бүс эзэллээ! +XP");
});

map.on("mouseenter", "runub-hex-fill", () => {
  map.getCanvas().style.cursor = "pointer";
});

map.on("mouseleave", "runub-hex-fill", () => {
  map.getCanvas().style.cursor = "";
});

// ---------------------------------------------------
// 8. STYLE LOAD / DAY-NIGHT
// ---------------------------------------------------

map.on("style.load", () => {
  cleanMapLayers();
  if (map.getLayer("building-3d")) {
    map.setLayoutProperty("building-3d", "visibility", "none");
  }
  if (show3D) addGameBuildings();
  if (showHex) addHexagons();
  updateTerritories();
  applyBasemapTheme();
  applyRunUBTrees(map, phase);
});

map.on("error", (event) => {
  console.error("RunUB map error:", event.error);
});

const status = document.querySelector<HTMLDivElement>("#status");

let statusTimeout: number | undefined;

function showStatus(message: string) {
  if (!status) return;

  status.textContent = message;
  status.style.display = "block";

  if (statusTimeout) {
    clearTimeout(statusTimeout);
  }

  statusTimeout = window.setTimeout(() => {
    status.style.display = "none";
  }, 2200);
}

map.once("load", () => {
  showStatus("RunUB Game Map ажиллаж байна!");
});

// ---------------------------------------------------
// 9. BUTTONS
// ---------------------------------------------------

document.querySelector("#toggle3d")?.addEventListener("click", () => {
  show3D = !show3D;

  const button = document.querySelector("#toggle3d");
  if (button) {
    button.textContent = show3D ? "3D: ON" : "3D: OFF";
  }

  if (show3D) {
    if (!map.getLayer("runub-building-base")) addGameBuildings();
    setBuildingVisibility(true);
    applyBasemapTheme();
  } else {
    setBuildingVisibility(false);
  }
});

document.querySelector("#toggleHex")?.addEventListener("click", () => {
  showHex = !showHex;

  const button = document.querySelector("#toggleHex");
  if (button) {
    button.textContent = showHex ? "Hex: ON" : "Hex: OFF";
  }

  for (const id of ["runub-hex-fill", "runub-hex-outline"]) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(
        id,
        "visibility",
        showHex ? "visible" : "none"
      );
    }
  }

  if (showHex && !map.getLayer("runub-hex-fill")) {
    addHexagons();
  }
});

document.querySelector("#home")?.addEventListener("click", () => {
  map.flyTo({
    center: UB_CENTER,
    zoom: 16.4,
    pitch: 58,
    bearing: -22,
    essential: true,
  });
});

document.querySelector("#visual-normal")?.addEventListener("click", () => {
  visualMode = "normal";
  localStorage.setItem("runub-visual", visualMode);
  applyTheme();
});

document.querySelector("#visual-neon")?.addEventListener("click", () => {
  visualMode = "neon";
  localStorage.setItem("runub-visual", visualMode);
  applyTheme();
});

for (const mode of ["auto", "day", "night"] as const) {
  document.querySelector(`#time-${mode}`)?.addEventListener("click", () => {
    timeMode = mode;
    localStorage.setItem("runub-time", timeMode);
    applyTheme();
  });
}

function applyTheme() {
  const nextPhase = getEffectivePhase();
  const nextThemeKey = getThemeKey();
  const phaseChanged = nextPhase !== phase;
  const themeChanged = nextThemeKey !== appliedThemeKey;

  if (!phaseChanged && !themeChanged) {
    updateThemeControls();
    return;
  }

  phase = nextPhase;
  appliedThemeKey = nextThemeKey;

  if (phaseChanged) {
    map.setStyle(STYLES[phase]);
    return;
  }

  applyBasemapTheme();
  if (map.getLayer("runub-trees")) setTheme(map, phase);
}

function updateAutomaticEnvironment() {
  if (timeMode === "auto") applyTheme();
}

window.setInterval(updateAutomaticEnvironment, 60_000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    updateAutomaticEnvironment();
  }
});

function cleanMapLayers() {
  const layers = map.getStyle().layers;

  const hideKeywords = [
    "poi",
    "airport",
    "bus",
    "railway",
    "road_shield",
    "housenumber",
    "transit",
  ];

  const keepImportant = [
    "place",
    "settlement",
    "country",
    "city",
  ];

  for (const layer of layers) {
    const id = (layer.id || "").toLowerCase();

    const shouldHide =
      hideKeywords.some((k) => id.includes(k)) &&
      !keepImportant.some((k) => id.includes(k));

    if (shouldHide) {
      try {
        map.setLayoutProperty(layer.id, "visibility", "none");
      } catch {}
    }
  }
}