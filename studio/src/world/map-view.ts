import { Map, setWorkerUrl, type AllPaintProperties, type CustomLayerInterface, type FilterSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";

import { nudelAsset } from "../config";
import { ENVIRONMENT_THEMES, autoPhase, type Phase, type VisualMode } from "@nudel/map/environment-theme";
import { environmentPaint } from "@nudel/map/environment-style";
import { applyEnvironmentLighting } from "@nudel/map/environment-lighting";
import { applyRunUBTrees, releaseDetachedRunUBTrees } from "@nudel/map/runub-trees";
import {
  buildingBaseExpression, buildingColorExpression, buildingHeightExpression,
  roofCapHeightExpression, roofColorExpression,
} from "@nudel/map/buildings/building-style";
import { BuildingArchitectureLayer } from "@nudel/map/buildings/building-architecture";
import { roofOpacityExpression } from "@nudel/map/buildings/building-lod";
import { applyKineticRoadTheme, installKineticRoads } from "@nudel/map/road-markings";
import { frontmost, polygonsOf } from "./building-pick";
import { INITIAL_VIEW, UB_CENTER, effectivePhase, themeKey, type TimeChoice } from "./view-state";

setWorkerUrl(workerUrl);

export type MapStatus =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; reason: "network" | "webgl" };

export interface CameraInfo { lng: number; lat: number; zoom: number; pitch: number; bearing: number }

export interface WorldMap {
  setTheme(visual: VisualMode, time: TimeChoice): void;
  resetView(): void;
  zoomBy(delta: number): void;
  resetNorth(): void;
  retry(): void;
  onStatus(listener: (status: MapStatus) => void): void;
  onCamera(listener: (camera: CameraInfo) => void): void;
  /** A layer drawn above NUDEL's buildings; kept across style changes and retries. */
  addOverlay(layer: CustomLayerInterface): void;
  /** The live MapLibre map, once created (a retry replaces it). */
  current(): Map | undefined;
  onMapCreated(listener: (map: Map) => void): void;
  /** NUDEL buildings (by feature id) left out of the city, so something else can stand there. */
  setHiddenBuildings(ids: readonly number[]): void;
  /** Outlines one building (hover feedback for the "replace building" tool); null clears it. */
  highlightBuilding(id: number | null): void;
  /** The NUDEL building under a canvas point, if any. */
  buildingAt(x: number, y: number): { id: number; lng: number; lat: number; height: number } | null;
}

const BUILDING_LAYERS = ["runub-building-shadow", "runub-building-base", "runub-building-roof", "runub-building-outline"];

const styleUrl = (phase: Phase) => nudelAsset(`/styles/${phase}.json`);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mirrors NUDEL map/src/main.ts so the Studio shows the city exactly as runners see it. */
export function createWorldMap(
  container: HTMLElement,
  initial: { visual: VisualMode; time: TimeChoice } = { visual: "neon", time: "auto" },
): WorldMap {
  let visual: VisualMode = initial.visual;
  let time: TimeChoice = initial.time;
  let phase: Phase = effectivePhase(time, autoPhase);
  let architecture: BuildingArchitectureLayer | undefined;
  let map: Map | undefined;
  let loaded = false;
  let styleReady = false;
  const statusListeners: ((s: MapStatus) => void)[] = [];
  const cameraListeners: ((c: CameraInfo) => void)[] = [];
  const overlays: CustomLayerInterface[] = [];
  const createdListeners: ((m: Map) => void)[] = [];
  let hidden: number[] = [];
  let highlighted: number | null = null;
  const hiddenFilter = () => (hidden.length
    ? ["!", ["in", ["id"], ["literal", hidden]]]
    : null) as FilterSpecification | null;
  const applyHidden = (m: Map) => {
    for (const id of BUILDING_LAYERS) if (m.getLayer(id)) m.setFilter(id, hiddenFilter());
    architecture?.refresh();
  };
  const applyHighlight = (m: Map) => {
    if (!m.getSource("openmaptiles")) return;
    if (!m.getLayer("studio-building-highlight")) {
      m.addLayer({
        id: "studio-building-highlight", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 13,
        filter: ["==", ["id"], -1],
        paint: {
          "fill-extrusion-color": "#4FD8EB",
          "fill-extrusion-opacity": 0.55,
          "fill-extrusion-height": ["+", buildingHeightExpression(), 0.4],
          "fill-extrusion-base": buildingBaseExpression(),
        },
      });
    }
    m.setFilter("studio-building-highlight", ["==", ["id"], highlighted ?? -1]);
  };
  const addOverlays = (m: Map) => {
    try {
      for (const layer of overlays) if (!m.getLayer(layer.id)) m.addLayer(layer);
    } catch (error) {
      // The style can be mid-update ("Style is not done loading"): try again on its next change.
      console.warn("[Studio] overlay deferred until the style settles", error);
      m.once("styledata", () => addOverlays(m));
    }
  };
  let lastStatus: MapStatus = { kind: "loading" };

  const emit = (status: MapStatus) => { lastStatus = status; statusListeners.forEach((l) => l(status)); };
  const key = () => themeKey(visual, phase);

  function emitCamera() {
    if (!map) return;
    const c = map.getCenter();
    const camera = { lng: c.lng, lat: c.lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    cameraListeners.forEach((l) => l(camera));
  }

  function paint<K extends keyof AllPaintProperties>(id: string, property: K, value: AllPaintProperties[K]) {
    if (map?.getLayer(id)) map.setPaintProperty(id, property, value);
  }

  function addBuildings(m: Map) {
    if (!m.getSource("openmaptiles")) return;
    const theme = ENVIRONMENT_THEMES[key()];
    const firstLabel = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const common = { source: "openmaptiles", "source-layer": "building", minzoom: 13 } as const;
    if (!m.getLayer("runub-building-shadow")) m.addLayer({
      id: "runub-building-shadow", type: "fill", ...common,
      paint: { "fill-color": theme.shadow, "fill-opacity": phase === "day" ? .35 : .5, "fill-translate": [3, 3] },
    }, firstLabel);
    if (!m.getLayer("runub-building-base")) m.addLayer({
      id: "runub-building-base", type: "fill-extrusion", ...common,
      paint: {
        "fill-extrusion-color": buildingColorExpression(key()),
        "fill-extrusion-height": buildingHeightExpression(),
        "fill-extrusion-base": buildingBaseExpression(),
        "fill-extrusion-opacity": 1,
        "fill-extrusion-vertical-gradient": true,
      },
    }, firstLabel);
    if (!m.getLayer("runub-building-roof")) m.addLayer({
      id: "runub-building-roof", type: "fill-extrusion", ...common,
      paint: {
        "fill-extrusion-color": roofColorExpression(key()),
        "fill-extrusion-base": buildingHeightExpression(),
        "fill-extrusion-height": roofCapHeightExpression(),
        "fill-extrusion-opacity": roofOpacityExpression(),
        "fill-extrusion-vertical-gradient": false,
      },
    }, firstLabel);
    if (!m.getLayer("runub-building-outline")) m.addLayer({
      id: "runub-building-outline", type: "line", ...common,
      paint: {
        "line-color": theme.buildingOutline ?? theme.ground.soil,
        "line-width": ["interpolate", ["linear"], ["zoom"], 15, .35, 17, .7],
        "line-opacity": .38,
      },
    }, firstLabel);
    if (!m.getLayer("runub-architecture")) {
      const layer = new BuildingArchitectureLayer({ visualMode: visual, phase });
      const labelId = m.getStyle().layers.find((l) => l.type === "symbol" && l.layout?.["text-field"])?.id;
      try { m.addLayer(layer, labelId); architecture = layer; }
      catch (error) {
        if (m.getLayer("runub-architecture")) m.removeLayer("runub-architecture"); else layer.onRemove();
        architecture = undefined;
        console.warn("[Studio] building details unavailable; plain buildings kept", error);
      }
    }
  }

  function applyTheme() {
    if (!map) return;
    const k = key();
    const theme = ENVIRONMENT_THEMES[k];
    const night = phase === "night";
    for (const layer of map.getStyle().layers ?? []) {
      if (layer.id.startsWith("runub-road-")) continue; // kinetic roads keep their own palette
      for (const [property, value] of Object.entries(environmentPaint(layer, k))) {
        map.setPaintProperty(layer.id, property as keyof AllPaintProperties, value as AllPaintProperties[keyof AllPaintProperties]);
      }
      if (layer.type === "fill-extrusion" && layer.id.startsWith("runub-building-")) {
        const roof = layer.id === "runub-building-roof";
        paint(layer.id, "fill-extrusion-color", roof ? roofColorExpression(k) : buildingColorExpression(k));
        paint(layer.id, "fill-extrusion-opacity", roof ? roofOpacityExpression() : 1);
        paint(layer.id, "fill-extrusion-vertical-gradient", !roof && !night);
      }
    }
    paint("runub-building-shadow", "fill-color", theme.shadow);
    paint("runub-building-shadow", "fill-opacity", night ? .45 : .35);
    paint("runub-building-outline", "line-color", theme.buildingOutline ?? theme.ground.soil);
    applyEnvironmentLighting(map, k);
    applyKineticRoadTheme(map, night);
    architecture?.setPalette({ visualMode: visual, phase });
  }

  function hideClutter(m: Map) {
    const hide = ["poi", "airport", "bus", "railway", "road_shield", "highway-shield", "one_way_arrow", "housenumber", "transit"];
    for (const layer of m.getStyle().layers) {
      const id = layer.id.toLowerCase();
      if (hide.some((k) => id.includes(k)) && !/place|settlement|country|city/.test(id)) {
        m.setLayoutProperty(layer.id, "visibility", "none");
      }
    }
    if (m.getLayer("building-3d")) m.setLayoutProperty("building-3d", "visibility", "none");
  }

  function build() {
    loaded = false;
    styleReady = false;
    emit({ kind: "loading" });
    let m: Map;
    try {
      m = new Map({
        container,
        style: styleUrl(phase),
        center: UB_CENTER,
        ...INITIAL_VIEW,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
    } catch (error) {
      console.error("[Studio] map could not start", error);
      emit({ kind: "error", reason: "webgl" });
      return;
    }
    map = m;
    m.on("styledataloading", () => {
      releaseDetachedRunUBTrees(m);
      if (architecture && !m.getLayer("runub-architecture")) { architecture.onRemove(); architecture = undefined; }
    });
    m.on("style.load", () => {
      styleReady = true;
      hideClutter(m);
      applyEnvironmentLighting(m, key());
      addBuildings(m);
      installKineticRoads(m, phase === "night");
      applyTheme();
      applyRunUBTrees(m, phase);
      applyHidden(m);
      applyHighlight(m);
      addOverlays(m);
    });
    // Ready as soon as the city is visible (style + first building tile), not after every tree file:
    // MapLibre's "load" waits for all resources, which took 20 s+ on a normal connection.
    const markReady = () => {
      if (loaded) return;
      loaded = true;
      // As in NUDEL: the licence starts as a small closed "i" and opens on tap.
      const credits = container.querySelector<HTMLDetailsElement>("details.maplibregl-ctrl-attrib");
      if (credits) { credits.open = false; credits.classList.remove("maplibregl-compact-show"); }
      emit({ kind: "ready" });
      emitCamera();
    };
    m.once("load", markReady);
    m.on("sourcedata", (event) => {
      if (styleReady && event.sourceId === "openmaptiles" && event.sourceDataType === "content") {
        m.once("render", markReady);
      }
    });
    m.on("error", (event) => {
      console.error("[Studio] map error", event.error);
      // Only a style that never arrives is fatal; a missing tile or tree file is not.
      if (!styleReady && !loaded) emit({ kind: "error", reason: "network" });
    });
    m.on("move", emitCamera);
    createdListeners.forEach((l) => l(m));
  }

  build();

  return {
    setTheme(nextVisual, nextTime) {
      visual = nextVisual;
      time = nextTime;
      phase = effectivePhase(time, autoPhase);
      // NUDEL changes paint in place so tiles and trees stay; the style URL only sets the start phase.
      // Before the style arrives there is nothing to paint: style.load applies the current theme.
      if (map && styleReady) applyTheme();
    },
    resetView() {
      const target = { center: UB_CENTER, ...INITIAL_VIEW };
      if (reducedMotion()) map?.jumpTo(target); else map?.flyTo({ ...target, duration: 1200 });
    },
    zoomBy(delta) {
      if (!map) return;
      const zoom = map.getZoom() + delta;
      if (reducedMotion()) map.jumpTo({ zoom }); else map.easeTo({ zoom, duration: 250 });
    },
    resetNorth() {
      if (reducedMotion()) map?.jumpTo({ bearing: 0 }); else map?.easeTo({ bearing: 0, duration: 400 });
    },
    retry() {
      map?.remove();
      map = undefined;
      architecture = undefined;
      build();
    },
    onStatus(listener) { statusListeners.push(listener); listener(lastStatus); },
    onCamera(listener) { cameraListeners.push(listener); },
    addOverlay(layer) {
      overlays.push(layer);
      if (map && styleReady) addOverlays(map);
    },
    current: () => map,
    setHiddenBuildings(ids) {
      hidden = [...ids];
      if (map && styleReady) applyHidden(map);
    },
    highlightBuilding(id) {
      if (id === highlighted) return;
      highlighted = id;
      if (map && styleReady) applyHighlight(map);
    },
    buildingAt(x, y) {
      if (!map?.getLayer("runub-building-base")) return null;
      const m = map;
      const hits = m.queryRenderedFeatures([x, y], { layers: ["runub-building-base"] })
        .filter((f) => typeof f.id === "number");
      if (!hits.length) return null;
      // Several extruded buildings can lie on the view ray; keep the one in front (see building-pick.ts).
      // Going up the ray by h metres moves h·tan(view angle) back towards the camera, against the bearing.
      const ground = m.unproject([x, y]);
      const canvas = m.getCanvas();
      const half = canvas.clientHeight / 2 || 1;
      const halfFov = (36.87 / 2) * (Math.PI / 180); // MapLibre's default vertical field of view
      const angle = Math.min(Math.PI / 2 - 0.02, Math.max(0,
        (m.getPitch() * Math.PI) / 180 + Math.atan(((half - y) / half) * Math.tan(halfFov))));
      const bearing = (m.getBearing() * Math.PI) / 180;
      const metresPerLat = 111_320;
      const metresPerLng = 111_320 * Math.cos((ground.lat * Math.PI) / 180);
      const rayAt = (altitude: number): [number, number] => {
        const back = altitude * Math.tan(angle);
        return [ground.lng - (back * Math.sin(bearing)) / metresPerLng, ground.lat - (back * Math.cos(bearing)) / metresPerLat];
      };
      const f = frontmost(hits.map((hit) => ({
        value: hit,
        base: Number(hit.properties?.render_min_height ?? 0),
        height: Number(hit.properties?.render_height ?? 0),
        polygons: polygonsOf(hit.geometry),
      })), rayAt)!;
      const at = m.unproject([x, y]);
      const height = Number(f.properties?.render_height ?? 0);
      return { id: f.id as number, lng: at.lng, lat: at.lat, height };
    },
    onMapCreated(listener) { createdListeners.push(listener); if (map) listener(map); },
  };
}
