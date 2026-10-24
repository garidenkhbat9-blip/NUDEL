import { Map, NavigationControl, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";

setWorkerUrl(workerUrl);

// Ulaanbaatar - Sukhbaatar Square
const UB_CENTER: [number, number] = [106.9176, 47.9189];

// Map styles
const STYLES = {
  day: "https://tiles.openfreemap.org/styles/liberty",
  night: "https://tiles.openfreemap.org/styles/dark",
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
  map.setStyle(STYLES.day);
  setActiveTheme("day");
});

nightButton?.addEventListener("click", () => {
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
