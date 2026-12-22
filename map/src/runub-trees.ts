import type { Map as MapLibreMap } from "maplibre-gl";
import { TreesLayer, setTheme } from "maplibre-landmarks";

export type RunUBPhase = "day" | "dawn" | "dusk" | "night";
const layersByMap = new WeakMap<MapLibreMap, Map<string, TreesLayer>>();

export function applyRunUBTrees(map: MapLibreMap, phase: RunUBPhase) {
  let existing = layersByMap.get(map);
  if (!existing) { existing = new Map(); layersByMap.set(map, existing); }
  // Forest on the mountains only: the city's parks show no trees (by request), and the forest data
  // has its patches inside the city cut out (public/data/runub-forest.geojson).
  const sources = [
    {
      sourceId: "runub-forest-source",
      helperId: "runub-forest-source-active",
      layerId: "runub-forest-trees",
      data: "/data/runub-forest.geojson",
      scatter: { forest: 1 / 65, wood: 1 / 65 },
      weights: { conifer: 0.8, deciduous: 0.1, birch: 0.1 },
      minZoom: 15,
      maxTrees: 2600,
      // Close up only: from afar the nearest-N budget showed as a lone oval of trees.
      thinBeyondM: 180,
      // A sparser subset, so the budget reaches the view's edge instead of ending in a hard ring.
      density: 0.3,
    },
  ] as const;

  const firstLabelId = map
    .getStyle()
    .layers?.find((layer) => layer.type === "symbol")?.id;
  const treesLayers = sources.map((source) => {
    if (map.getLayer(source.layerId)) {
      return existing.get(source.layerId);
    }

    if (!map.getSource(source.sourceId)) {
      map.addSource(source.sourceId, {
        type: "geojson",
        data: source.data,
        // Trees show from zoom 13.5: finer GeoJSON tiles than 14 only cost worker time.
        maxzoom: 14,
        attribution: "© OpenStreetMap contributors",
      });
    }

    if (!map.getLayer(source.helperId)) {
      map.addLayer({
        id: source.helperId,
        type: "circle",
        source: source.sourceId,
        minzoom: Math.floor(source.minZoom),
        paint: {
          "circle-radius": 1,
          "circle-opacity": 0,
        },
      });
    }

    const trees = new TreesLayer({
      id: source.layerId,
      source: source.sourceId,
      sourceLayers: { points: "", polygons: "", water: "" },
      scatter: source.scatter,
      weights: source.weights,
      density: source.density,
      minZoom: source.minZoom,
      fullDensityZoom: 15,
      maxTrees: source.maxTrees,
      lodDistanceM: 300,
      thinBeyondM: source.thinBeyondM,
      farCutoff: true,
      scatterSkipRatio: 0.1,
      riseMs: 0,
      // No sway: each sway frame redraws the whole 3D map, which kept phones busy while idle.
      wind: { strength: 0, directionDeg: 250, fps: 15 },
      season: "auto",
      snow: true,
    });

    if (firstLabelId) {
      map.addLayer(trees, firstLabelId);
    } else {
      map.addLayer(trees);
    }
    existing.set(source.layerId, trees);
    return trees;
  });

  setTheme(map, phase);
  return treesLayers;
}

export function getRunUBTreeStats(map: MapLibreMap) {
  return [...(layersByMap.get(map)?.entries() ?? [])].map(([id, layer]) => ({ id, season: layer.getSeason(), ...layer.getStats() }));
}

export function releaseDetachedRunUBTrees(map: MapLibreMap): void {
  const layers = layersByMap.get(map);
  for (const [id, layer] of layers ?? []) {
    if (!map.getLayer(id)) {
      // setStyle can detach custom layers without calling their onRemove. Stop
      // source/terrain listeners BEFORE the new style emits its terrain event.
      layer.onRemove();
      layers?.delete(id);
    }
  }
}
