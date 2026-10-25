import { setTheme } from "maplibre-landmarks";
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

type Theme = "day" | "night";
type AutoPhase = "dawn" | "day" | "dusk" | "night";
type Territory = "owned" | "enemy" | "neutral";

const UB_CENTER: [number, number] = [106.9176, 47.9189];

const STYLES = {
  day: "/styles/day.json",
  night: "/styles/night.json",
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

function getAutoPhase(): AutoPhase {
  const hour = getUlaanbaatarHour();

  if (hour >= 6 && hour < 9) return "dawn";
  if (hour >= 9 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

function getBaseTheme(phase: AutoPhase): Theme {
  return phase === "night" || phase === "dusk" ? "night" : "day";
}

let autoPhase = getAutoPhase();
let theme: Theme = getBaseTheme(autoPhase);
let show3D = true;
let showHex = true;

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

const map = new Map({
  container: "map",
  style: STYLES[theme],
  center: UB_CENTER,
  zoom: 16,
  pitch: 52,
  bearing: -15,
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
}

function addGameBuildings() {
  if (!show3D) return;
  if (!map.getSource("openmaptiles")) return;

  removeBuildingLayers();

  const appearances = {
    dawn: {
      baseColor: "#DCCFB2",
      tallColor: "#B89F74",
      outlineColor: "rgba(120, 102, 78, 0.55)",
      shadowColor: "rgba(90, 70, 40, 0.18)",
      lightColor: "#FFD6A5",
      lightIntensity: 0.7,
    },
    day: {
      baseColor: "#DCCFB2",
      tallColor: "#B89F74",
      outlineColor: "rgba(120, 102, 78, 0.55)",
      shadowColor: "rgba(90, 70, 40, 0.18)",
      lightColor: "#FFE7C2",
      lightIntensity: 0.75,
    },
    dusk: {
      baseColor: "#806A67",
      tallColor: "#AA806E",
      outlineColor: "rgba(235, 190, 170, 0.4)",
      shadowColor: "rgba(25, 15, 30, 0.25)",
      lightColor: "#FFB07A",
      lightIntensity: 0.62,
    },
    night: {
      baseColor: "#5870A3",
      tallColor: "#86A0E0",
      outlineColor: "rgba(210, 225, 255, 0.35)",
      shadowColor: "rgba(0,0,0,0.22)",
      lightColor: "#D6E3FF",
      lightIntensity: 0.68,
    },
  } satisfies Record<AutoPhase, {
    baseColor: string;
    tallColor: string;
    outlineColor: string;
    shadowColor: string;
    lightColor: string;
    lightIntensity: number;
  }>;
  const appearance = appearances[autoPhase];

  const layers = map.getStyle().layers;
  const firstLabelLayer = layers.find((l) => l.type === "symbol");

  // 1. shadow
  map.addLayer(
    {
      id: "runub-building-shadow",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-color": appearance.shadowColor,
        "fill-opacity": theme === "day" ? 0.35 : 0.5,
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
      minzoom: 14,
      filter: [
        "<",
        ["coalesce", ["to-number", ["get", "render_height"]], 0],
        20,
      ],
      paint: {
        "fill-extrusion-color": appearance.baseColor,
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14, 0,
          15.5, ["max", 6, ["coalesce", ["to-number", ["get", "render_height"]], 10]],
        ],
        "fill-extrusion-base": [
          "coalesce",
          ["to-number", ["get", "render_min_height"]],
          0,
        ],
        "fill-extrusion-opacity": 0.97,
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
      minzoom: 14,
      filter: [
        ">=",
        ["coalesce", ["to-number", ["get", "render_height"]], 0],
        20,
      ],
      paint: {
        "fill-extrusion-color": appearance.tallColor,
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14, 0,
          15.5, ["max", 18, ["coalesce", ["to-number", ["get", "render_height"]], 28]],
        ],
        "fill-extrusion-base": [
          "coalesce",
          ["to-number", ["get", "render_min_height"]],
          0,
        ],
        "fill-extrusion-opacity": 0.98,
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
      minzoom: 15,
      paint: {
        "line-color": appearance.outlineColor,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          15, 0.5,
          17, 1.2
        ],
        "line-opacity": 0.85,
      },
    },
    firstLabelLayer?.id
  );

  map.setLight({
  anchor: "viewport",
  color: appearance.lightColor,
  intensity: appearance.lightIntensity,
  position: [1.4, 210, 40],
});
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
          theme === "day" ? "#8495A3" : "#5A789A",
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
  if (show3D) addGameBuildings();
  if (showHex) addHexagons();
  updateTerritories();
  applyRunUBTrees(map, autoPhase);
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

  if (!show3D) {
    removeBuildingLayers();
  }

  if (show3D) addGameBuildings();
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

function updateAutomaticEnvironment() {
  const nextPhase = getAutoPhase();

  if (nextPhase === autoPhase) return;

  autoPhase = nextPhase;
  const nextTheme = getBaseTheme(nextPhase);

  if (nextTheme !== theme) {
    theme = nextTheme;
    map.setStyle(STYLES[theme]);
    return;
  }

  if (map.getLayer("runub-trees")) setTheme(map, autoPhase);
  if (show3D) {
    addGameBuildings();
  }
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
