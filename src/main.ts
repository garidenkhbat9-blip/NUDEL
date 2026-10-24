import { Map, NavigationControl, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";

setWorkerUrl(workerUrl);

// Ulaanbaatar - Sukhbaatar Square
const UB_CENTER: [number, number] = [106.9176, 47.9189];

// Map styles
const STYLES = {
  day: "/styles/day.json",
  night: "/styles/night.json",
};
// Find root container
const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App container not found");
}

// UI
app.innerHTML = `
  <div id="map"></div>

  <div class="toolbar">
    <div class="brand">
      <strong>RunUB</strong>
      <span>Ulaanbaatar Map</span>
    </div>

    <div class="buttons">
      <button id="day" class="active">☀ Day</button>
      <button id="night">☾ Night</button>
      <button id="home">⌖ UB Center</button>
    </div>
  </div>

  <div id="status">Газрын зураг ачаалж байна...</div>
`;

// Initialize the map
const map = new Map({
  container: "map",
  style: STYLES.day,
  center: UB_CENTER,
  zoom: 13,
  pitch: 0,
  bearing: 0,
  attributionControl: { compact: true },
});

// Zoom and rotation controls
map.addControl(
  new NavigationControl({
    showZoom: true,
    showCompass: true,
  }),
  "bottom-right"
);

// Status element
const status = document.querySelector<HTMLDivElement>("#status");

function showStatus(message: string) {
  if (!status) return;

  status.textContent = message;
  status.style.display = "block";
}

// Map successfully loaded
map.on("load", () => {
  showStatus("Улаанбаатарын газрын зураг ачаалагдлаа!");

  window.setTimeout(() => {
    if (status) {
      status.style.display = "none";
    }
  }, 2000);
});

// Map errors
map.on("error", (event) => {
  console.error("MapLibre error:", event.error);

  showStatus(
    "Газрын зураг ачаалахад алдаа гарлаа. F12 → Console шалгана уу."
  );
});

// Buttons
const dayButton = document.querySelector<HTMLButtonElement>("#day");
const nightButton = document.querySelector<HTMLButtonElement>("#night");
const homeButton = document.querySelector<HTMLButtonElement>("#home");

function setActiveTheme(theme: "day" | "night") {
  dayButton?.classList.toggle("active", theme === "day");
  nightButton?.classList.toggle("active", theme === "night");
}

dayButton?.addEventListener("click", () => {
  currentTheme = "day";
  map.setStyle(STYLES.day);
  setActiveTheme("day");
});

nightButton?.addEventListener("click", () => {
  currentTheme = "night";
  map.setStyle(STYLES.night);
  setActiveTheme("night");
});
homeButton?.addEventListener("click", () => {
  map.flyTo({
    center: UB_CENTER,
    zoom: 13,
    pitch: 0,
    bearing: 0,
    speed: 1.2,
    essential: true,
  });
});

let currentTheme: "day" | "night" = "day";

function add3DBuildings() {
  if (map.getLayer("runub-3d-buildings")) return;

  // Our OpenFreeMap style uses this vector source.
  if (!map.getSource("openmaptiles")) {
    console.warn("OpenMapTiles source not found");
    return;
  }

  const layers = map.getStyle().layers;

  // Keep map labels above the 3D buildings.
  const labelLayer = layers.find(
    (layer) =>
      layer.type === "symbol" &&
      layer.layout &&
      "text-field" in layer.layout
  );

  map.addLayer(
    {
      id: "runub-3d-buildings",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      filter: ["!=", ["get", "hide_3d"], true],
      paint: {
        "fill-extrusion-color":
          currentTheme === "day" ? "#C7CFD3" : "#344968",

        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14, 0,
          15, ["coalesce", ["get", "render_height"], 8]
        ],

        "fill-extrusion-base": [
          "coalesce",
          ["get", "render_min_height"],
          0
        ],

        "fill-extrusion-opacity": 0.85
      }
    },
    labelLayer?.id
  );
}

// Runs again whenever Day/Night changes.
map.on("style.load", add3DBuildings);

// Tilt camera so the buildings are visible.
map.once("load", () => {
  map.easeTo({
    zoom: 16,
    pitch: 55,
    bearing: -15,
    duration: 1500
  });
});
