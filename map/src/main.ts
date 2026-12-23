import { ENVIRONMENT_THEMES, autoPhase, type Phase, type EnvironmentKey } from "./environment-theme";
import { environmentPaint } from "./environment-style";
import { applyEnvironmentLighting } from "./environment-lighting";
import { installCurrentLocation } from "./current-location";
import { installTerritory } from "./territory-layer";
import { installViewportBridge } from "./viewport-bridge";
import { installPublishedWorld } from "./published-world";
import { publishedEnvironment } from "./published-environment";
import { mountainsEnabled, mountainsSupported, setMountainsDefault, setMountainsEnabled } from "./terrain/mountains";
import type {
  AllPaintProperties,
} from "maplibre-gl";
import {
  Map,
  NavigationControl,
  setWorkerCount,
  setWorkerUrl,
} from "maplibre-gl";

import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { applyRunUBTrees, releaseDetachedRunUBTrees } from "./runub-trees";
import { buildingBaseExpression, buildingHeightExpression, buildingColorExpression, roofColorExpression, roofCapHeightExpression } from "./buildings/building-style";
// Facade detail (three.js geometry) loads after the first idle; plain extrusions show until then.
import type { BuildingArchitectureLayer } from "./buildings/building-architecture";
import { roofOpacityExpression } from "./buildings/building-lod";
import { applyKineticRoadTheme, installKineticRoads } from "./road-markings";

setWorkerUrl(workerUrl);
// MapLibre parses tiles in one worker outside Safari: a pan to a new area then waits on one queue.
// Two or three (by the device's cores) parse in parallel. Must be set before the first map.
setWorkerCount(Math.max(1, Math.min((navigator.hardwareConcurrency || 2) >= 6 ? 3 : 2, (navigator.hardwareConcurrency || 2) - 1)));

// ---------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------

type TimeMode = "auto" | "day" | "night";
type ThemeKey = EnvironmentKey;
const UB_CENTER: [number, number] = [106.9176, 47.9189];
const INITIAL_3D_VIEW = { zoom: 16, pitch: 58, bearing: -15 };

const STYLES: Record<Phase, string> = {
  day: "/styles/day.json",
  night: "/styles/night.json",
};

const storedChoice = <T extends string>(
  key: string,
  values: readonly T[],
  fallback: T
): T => {
  let value: string | null = null;
  try { value = localStorage.getItem(key); } catch { /* Private browsing can deny storage. */ }
  return values.find((choice) => choice === value) ?? fallback;
};

// Neon is the only map style. The app never sends one; a stored "normal" from
// before is replaced so the old choice cannot come back.
const visualMode = "neon" as const;
try {
  if (localStorage.getItem("runub-visual") !== visualMode) localStorage.setItem("runub-visual", visualMode);
} catch { /* Private browsing can deny storage. */ }
let timeMode: TimeMode = storedChoice(
  "runub-time",
  ["auto", "day", "night"] as const,
  "auto"
);

function getEffectivePhase(): Phase {
  return timeMode === "auto" ? autoPhase() : timeMode;
}

function getThemeKey(): ThemeKey {
  return `${visualMode}-${getEffectivePhase()}`;
}

let phase = getEffectivePhase();
let appliedThemeKey = getThemeKey();
let show3D = true;
let architectureLayer: BuildingArchitectureLayer | undefined;
let ArchitectureLayer: typeof BuildingArchitectureLayer | undefined;
let architectureLoading = false;
let firstIdle = false;

// ---------------------------------------------------
// 2. HTML
// ---------------------------------------------------

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App container not found");
}

app.innerHTML = `
  <div id="map"></div>

  <button id="layers-toggle" class="floating-control layers-toggle" type="button"
    aria-label="Layers" aria-expanded="false" aria-controls="layers-panel" title="Layers">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5" /></svg>
  </button>
  <section id="layers-panel" class="layers-panel" aria-labelledby="layers-title" hidden>
    <div class="layers-heading">
      <h2 id="layers-title">Давхарга</h2>
      <button id="layers-close" type="button" aria-label="Close layers" title="Close layers">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12 M6 18 18 6" /></svg>
      </button>
    </div>
    <div class="layer-setting">
      <span class="setting-label">Гэрэлтүүлэг</span>
      <div class="setting-group" role="group" aria-label="Өдөр, шөнийн горим">
        <button id="time-day" type="button">Өдөр</button>
        <button id="time-night" type="button">Шөнө</button>
        <button id="time-auto" type="button">Авто</button>
      </div>
    </div>
    <div class="layer-setting depth-setting">
      <button id="toggle3d" class="switch" type="button" role="switch" aria-checked="true">
        <span class="switch-label">3D барилга</span>
        <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
      </button>
    </div>
    <div class="layer-setting depth-setting" id="mountains-setting">
      <button id="toggle-mountains" class="switch" type="button" role="switch" aria-checked="true">
        <span class="switch-label">3D уулс</span>
        <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
      </button>
    </div>
  </section>
  <button id="home" class="floating-control center-control" type="button" aria-label="Center on your location" title="Center on your location">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /><path d="M12 2v4 M12 18v4 M2 12h4 M18 12h4" /></svg>
  </button>

  <div id="status" role="status">Газрын зураг ачаалж байна...</div>
`;

// ---------------------------------------------------
// 3. MAP INITIALIZATION
// ---------------------------------------------------

const mapInitializationStarted = performance.now();
export const map = new Map({
  container: "map",
  style: STYLES[phase],
  center: UB_CENTER,
  ...INITIAL_3D_VIEW,
  locale: { "AttributionControl.ToggleAttribution": "Газрын зургийн лиценз" },
  attributionControl: {
    compact: true,
    customAttribution: '<a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre</a>',
  },
  // Phones have 3x screens: drawing every one of those pixels (9x the work) with multisampling
  // on top made zooming stutter. Up to 2x looks the same there, and dense screens need no MSAA.
  pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  canvasContextAttributes: { antialias: (window.devicePixelRatio || 1) < 2 },
});
// The world published from NUDEL World Studio: set up before any building tile is requested.
installPublishedWorld(map);

const attribution = map.getContainer().querySelector<HTMLDetailsElement>(".maplibregl-ctrl-attrib");
if (attribution) {
  // MapLibre opens the credits whenever it turns compact; start with only the "i".
  let compact = false;
  const updateCompact = () => {
    const next = attribution.classList.contains("maplibregl-compact");
    if (next && !compact && attribution.classList.contains("maplibregl-compact-show")) {
      attribution.querySelector("summary")?.click();
    }
    compact = next;
  };
  const disclosure = new MutationObserver(updateCompact);
  disclosure.observe(attribution, { attributes: true, attributeFilter: ["class"] });
  updateCompact();
  map.on("dragend", () => {
    if (attribution.matches(".maplibregl-compact:not(.maplibregl-compact-show)")) attribution.open = false;
  });
  map.once("remove", () => disclosure.disconnect());
}

export function getBuildingStats() { return architectureLayer?.getStats(); }
export function getBuildingSelection() { return architectureLayer?.getSelection() ?? []; }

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

// Compass only: pinch and double-tap zoom; no zoom buttons.
map.addControl(new NavigationControl({ showZoom: false }), "top-right");

// H3 territory from the app's `nudel.territory` message, drawn under roads and buildings.
const territory = installTerritory(map, getThemeKey);
// Visible bounds to the app (`nudel.viewport`), once the handshake completes.
const viewportConnected = installViewportBridge(map);

// TEMPORARY boundary collector. In Vite dev, open /?tree-coordinates=1 and
// click around a zone. Copy the latest complete array from DevTools Console
// into scripts/build-runub-trees.py's "coordinates" field. Reload to reset.
// Delete this block after collecting boundaries; it is disabled in production.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('tree-coordinates')) {
  const coordinates: [number, number][] = [];
  map.on('click', event => {
    coordinates.push([Number(event.lngLat.lng.toFixed(7)), Number(event.lngLat.lat.toFixed(7))]);
    console.info('[tree-zone coordinates]', JSON.stringify(coordinates));
  });
}

// ---------------------------------------------------
// 4. GAME STYLE 3D BUILDINGS
// ---------------------------------------------------

function safePaint<K extends keyof AllPaintProperties>(
  layerId: string,
  property: K,
  value: AllPaintProperties[K]
) {
  if (map.getLayer(layerId)) {
    map.setPaintProperty(layerId, property, value);
  }
}

function applyBasemapTheme() {
  const key = getThemeKey();
  const theme = ENVIRONMENT_THEMES[key];
  const night = phase === "night";
  for (const layer of map.getStyle().layers ?? []) {
    // Kinetic roads have their own palette (road-markings.ts), applied below.
    if (layer.id.startsWith("runub-road-")) continue;
    for (const [property, value] of Object.entries(environmentPaint(layer, key))) {
      map.setPaintProperty(layer.id, property as keyof AllPaintProperties, value as AllPaintProperties[keyof AllPaintProperties]);
    }
    if (layer.type === "fill-extrusion" && layer.id.startsWith("runub-building-")) {
      safePaint(layer.id, "fill-extrusion-color", layer.id === "runub-building-roof"
        ? roofColorExpression(key) : buildingColorExpression(key));
      safePaint(layer.id, "fill-extrusion-opacity", layer.id === "runub-building-roof" ? roofOpacityExpression() : 1);
      safePaint(layer.id, "fill-extrusion-vertical-gradient", layer.id !== "runub-building-roof" && !night);
    }
  }
  safePaint("runub-building-shadow", "fill-color", theme.shadow);
  safePaint("runub-building-shadow", "fill-opacity", night ? .45 : .35);
  safePaint("runub-building-outline", "line-color", theme.buildingOutline ?? theme.ground.soil);
  safePaint("runub-building-outline", "line-opacity", .12);
  applyEnvironmentLighting(map, key);
  applyKineticRoadTheme(map, night);
  architectureLayer?.setPalette({ visualMode, phase });
  territory.applyTheme();
  document.documentElement.style.setProperty("--world-accent", theme.uiAccent);
  updateThemeControls();
}

function updateThemeControls() {
  document.documentElement.dataset.visualMode = visualMode;
  document.documentElement.dataset.timeMode = timeMode;
  document.documentElement.dataset.phase = phase;
  for (const mode of ["auto", "day", "night"]) {
    document.querySelector(`#time-${mode}`)?.setAttribute("aria-pressed", String(timeMode === mode));
  }
  document.querySelector("#time-auto")?.classList.toggle("active", timeMode === "auto");
  document.querySelector("#time-day")?.classList.toggle("active", timeMode === "day");
  document.querySelector("#time-night")?.classList.toggle("active", timeMode === "night");
}

export function addGameBuildings() {
  if (!show3D) return;
  if (!map.getSource("openmaptiles")) return;

  // Idempotent setup: never tear down a healthy base to refresh decoration.
  const theme = ENVIRONMENT_THEMES[getThemeKey()];
  const outlineColor = theme.buildingOutline ?? theme.ground.soil;
  const shadowColor = theme.shadow;

  const layers = map.getStyle().layers;
  const firstLabelLayer = layers.find((l) => l.type === "symbol");

  // 1. shadow
  if (!map.getLayer("runub-building-shadow")) map.addLayer(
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

  // One opaque, full-height source of truth at every zoom. Roof accents never
  // replace or mutate these buildings, and no feature IDs are needed for visibility.
  if (!map.getLayer("runub-building-base")) map.addLayer({
    id: "runub-building-base",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 13,
    paint: {
      "fill-extrusion-color": buildingColorExpression(getThemeKey()),
      "fill-extrusion-height": buildingHeightExpression(),
      "fill-extrusion-base": buildingBaseExpression(),
      "fill-extrusion-opacity": 1,
      "fill-extrusion-vertical-gradient": true,
      "fill-extrusion-height-transition": { duration: 0 },
      "fill-extrusion-color-transition": { duration: 0 },
    },
  }, firstLabelLayer?.id);

  // One native, opaque 18 cm cap from the same source footprints. It adds roof
  // tint without replacing the body, extra data downloads, or per-building meshes.
  // The raised top avoids coplanar surfaces; holes and complex roofs stay native.
  if (!map.getLayer("runub-building-roof")) map.addLayer({
    id: "runub-building-roof",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 13,
    paint: {
      "fill-extrusion-color": roofColorExpression(getThemeKey()),
      "fill-extrusion-base": buildingHeightExpression(),
      "fill-extrusion-height": roofCapHeightExpression(),
      "fill-extrusion-opacity": roofOpacityExpression(),
      "fill-extrusion-opacity-transition": { duration: 0 },
      "fill-extrusion-vertical-gradient": false,
      "fill-extrusion-height-transition": { duration: 0 },
      "fill-extrusion-base-transition": { duration: 0 },
      "fill-extrusion-color-transition": { duration: 0 },
    },
  }, firstLabelLayer?.id);

  // 4. outline
  if (!map.getLayer("runub-building-outline")) map.addLayer(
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
          15, 0.35,
          17, 0.7
        ],
        "line-opacity": 0.38,
      },
    },
    firstLabelLayer?.id
  );

  addArchitectureLayer();
}

/** Loads the facade layer once, after the map first went idle, and only with 3D on. */
function loadArchitecture() {
  if (!firstIdle || !show3D || ArchitectureLayer || architectureLoading) return;
  architectureLoading = true;
  import("./buildings/building-architecture").then(({ BuildingArchitectureLayer: Layer }) => {
    ArchitectureLayer = Layer;
    // Tiles may still be loading (isStyleLoaded is then false); the base layer is what matters.
    // Mid style switch it is missing, and style.load adds the facades instead.
    if (map.getLayer("runub-building-base")) addArchitectureLayer();
  }).catch(error => {
    // The plain extrusions stay; a later idle or 3D toggle tries again.
    console.warn("[RunUB enhancements unavailable; native buildings preserved]", error);
  }).finally(() => { architectureLoading = false; });
}

map.once("idle", () => { firstIdle = true; loadArchitecture(); });

function addArchitectureLayer() {
  if (!show3D || !ArchitectureLayer || map.getLayer("runub-architecture")) return;

  const layer = new ArchitectureLayer({ visualMode, phase });
  const firstLabel = map
    .getStyle()
    .layers
    .find((styleLayer) => styleLayer.type === "symbol" && styleLayer.layout?.["text-field"])
    ?.id;
  try {
    map.addLayer(layer, firstLabel);
    architectureLayer = layer;
  } catch (error) {
    // Optional WebGL decoration must not abort the map's setup or touch bodies.
    // Dispose resources even when onAdd failed partway through initialization.
    if (map.getLayer("runub-architecture")) map.removeLayer("runub-architecture");
    else layer.onRemove();
    architectureLayer = undefined;
    console.warn("[RunUB enhancements unavailable; native buildings preserved]", error);
  }
}

function setBuildingVisibility(visible: boolean) {
  const visibility = visible ? "visible" : "none";
  for (const id of [
    "runub-building-shadow",
    "runub-building-base",
    "runub-building-roof",
    "runub-building-tall",
    "runub-building-outline",
    "runub-architecture",
  ]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visibility);
  }
}

// ---------------------------------------------------
// 8. STYLE LOAD / DAY-NIGHT
// ---------------------------------------------------

map.on("styledataloading", () => {
  releaseDetachedRunUBTrees(map);
  if (architectureLayer && !map.getLayer("runub-architecture")) {
    architectureLayer.onRemove();
    architectureLayer = undefined;
  }
});

map.on("style.load", () => {
  phase = getEffectivePhase();
  appliedThemeKey = getThemeKey();
  if (!map.getLayer("runub-architecture")) architectureLayer = undefined;
  cleanMapLayers();
  applyEnvironmentLighting(map, appliedThemeKey);
  if (map.getLayer("building-3d")) {
    map.setLayoutProperty("building-3d", "visibility", "none");
  }
  if (show3D) addGameBuildings();
  installKineticRoads(map, phase === "night");
  applyBasemapTheme();
  applyRunUBTrees(map, phase);
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('diagnostics')) {
    void import('./dev-diagnostics').then(({ installDiagnostics }) => {
      const existing = (window as unknown as { runubDiagnostics?: { apply(): void } }).runubDiagnostics;
      if (existing) existing.apply(); else installDiagnostics(map, () => architectureLayer);
    });
  }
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
    statusTimeout = undefined;
  }, 2200);
}

map.once("load", () => {
  // Only the loading message is still up; a timed message hides itself.
  if (status && statusTimeout === undefined) status.style.display = "none";
});

// ---------------------------------------------------
// 9. BUTTONS
// ---------------------------------------------------

const layersToggle = document.querySelector<HTMLButtonElement>("#layers-toggle")!;
const layersPanel = document.querySelector<HTMLElement>("#layers-panel")!;
const layersClose = document.querySelector<HTMLButtonElement>("#layers-close")!;

function setLayersOpen(open: boolean, restoreFocus = false) {
  layersPanel.hidden = !open;
  layersToggle.setAttribute("aria-expanded", String(open));
  if (open) layersClose.focus({ preventScroll: true });
  else if (restoreFocus) layersToggle.focus({ preventScroll: true });
}

layersToggle.addEventListener("click", () => setLayersOpen(layersPanel.hidden === true));
layersClose.addEventListener("click", () => setLayersOpen(false, true));
document.addEventListener("pointerdown", (event) => {
  if (!layersPanel.hidden && event.target instanceof Node
    && !layersPanel.contains(event.target) && !layersToggle.contains(event.target)) {
    setLayersOpen(false, layersPanel.contains(document.activeElement));
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !layersPanel.hidden) {
    event.preventDefault();
    setLayersOpen(false, true);
  }
});
layersPanel.addEventListener("focusout", (event) => {
  if (event.relatedTarget instanceof Node && !layersPanel.contains(event.relatedTarget)
    && !layersToggle.contains(event.relatedTarget)) setLayersOpen(false);
});

// 3D mountains (Bogd Khan, Zaisan…): on by default; a slow phone can switch them off.
{
  const toggle = document.querySelector<HTMLButtonElement>("#toggle-mountains");
  if (!mountainsSupported()) document.querySelector<HTMLElement>("#mountains-setting")?.remove();
  toggle?.setAttribute("aria-checked", String(mountainsEnabled()));
  toggle?.addEventListener("click", () => {
    const on = !mountainsEnabled();
    toggle.setAttribute("aria-checked", String(on));
    setMountainsEnabled(map, on, phase === "night");
  });
}

// Defaults published from the Studio (Environment). A rider's own choice on this phone wins.
void publishedEnvironment().then((environment) => {
  if (!environment) return;
  if (storedChoice("runub-time", ["auto", "day", "night", ""] as const, "") === "") {
    timeMode = environment.time;
    applyTheme();
  }
  setMountainsDefault(map, environment.mountains, phase === "night");
  document.querySelector("#toggle-mountains")?.setAttribute("aria-checked", String(mountainsEnabled()));
});

document.querySelector("#toggle3d")?.addEventListener("click", () => {
  show3D = !show3D;

  document.querySelector("#toggle3d")?.setAttribute("aria-checked", String(show3D));

  if (show3D) {
    if (!map.getLayer("runub-building-base")) addGameBuildings();
    setBuildingVisibility(true);
    architectureLayer?.refresh();
    loadArchitecture();
    applyBasemapTheme();
  } else {
    setBuildingVisibility(false);
  }
});

document.querySelector("#home")?.addEventListener("click",
  installCurrentLocation(map, showStatus, INITIAL_3D_VIEW, territory.setTerritory, viewportConnected));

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

  // Change paint and lighting in place: preserve tiles, geometry, and trees.
  if (!map.getLayer("runub-building-base") && !map.isStyleLoaded()) {
    updateThemeControls();
    return;
  }
  applyBasemapTheme();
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
    "highway-shield",
    "one_way_arrow",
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

    if (/^label_(city|town|village)/.test(id)) {
      map.setLayerZoomRange(layer.id, layer.minzoom ?? 0, 14);
    }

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
