import type { Map as MapLibreMap } from "maplibre-gl";
import { TreesLayer, setTheme } from "maplibre-landmarks";

export type RunUBPhase = "day" | "dawn" | "dusk" | "night";
const layersByMap = new WeakMap<MapLibreMap, Map<string, TreesLayer>>();

export function applyRunUBTrees(map: MapLibreMap, phase: RunUBPhase) {
  let existing = layersByMap.get(map);
  if (!existing) { existing = new Map(); layersByMap.set(map, existing); }
  const sources = [
    {
      sourceId: "runub-forest-source",
      helperId: "runub-forest-source-active",
      layerId: "runub-forest-trees",
      data: "/data/runub-forest.geojson",
      scatter: { forest: 1 / 65, wood: 1 / 65 },
      weights: { conifer: 0.8, deciduous: 0.1, birch: 0.1 },
      minZoom: 13.5,
      maxTrees: 2200,
    },
    {
      sourceId: "runub-urban-green-source",
      helperId: "runub-urban-green-source-active",
      layerId: "runub-trees",
      data: "/data/runub-trees.geojson",
      scatter: { park: 1 / 220, green: 1 / 500 },
      weights: { conifer: 0.35, deciduous: 0.4, birch: 0.25 },
      minZoom: 14,
      maxTrees: 1400,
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
        attribution: "© OpenStreetMap contributors",
      });
    }

    if (!map.getLayer(source.helperId)) {
      map.addLayer({
        id: source.helperId,
        type: "circle",
        source: source.sourceId,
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
      density: 1,
      minZoom: source.minZoom,
      fullDensityZoom: 15,
      maxTrees: source.maxTrees,
      lodDistanceM: 300,
      thinBeyondM: 450,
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
