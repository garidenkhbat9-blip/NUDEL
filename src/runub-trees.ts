import type { Map as MapLibreMap } from "maplibre-gl";
import { TreesLayer, setTheme } from "maplibre-landmarks";

export type RunUBPhase = "day" | "dawn" | "dusk" | "night";

export function applyRunUBTrees(map: MapLibreMap, phase: RunUBPhase) {
  const sources = [
    {
      sourceId: "runub-forest-source",
      helperId: "runub-forest-source-active",
      layerId: "runub-forest-trees",
      data: "/data/runub-forest.geojson",
      scatter: { forest: 1 / 65, wood: 1 / 65 },
      weights: { conifer: 0.8, deciduous: 0.1, birch: 0.1 },
      minZoom: 13,
      maxTrees: 4800,
    },
    {
      sourceId: "runub-urban-green-source",
      helperId: "runub-urban-green-source-active",
      layerId: "runub-trees",
      data: "/data/runub-trees.geojson",
      scatter: { park: 1 / 220, green: 1 / 500 },
      weights: { conifer: 0.35, deciduous: 0.4, birch: 0.25 },
      minZoom: 14,
      maxTrees: 1800,
    },
  ] as const;

  const firstLabelId = map
    .getStyle()
    .layers?.find((layer) => layer.type === "symbol")?.id;
  const treesLayers = sources.map((source) => {
    if (map.getLayer(source.layerId)) {
      map.removeLayer(source.layerId);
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
      wind: { strength: 0.15, directionDeg: 250, fps: 15 },
      season: "auto",
      snow: true,
    });

    if (firstLabelId) {
      map.addLayer(trees, firstLabelId);
    } else {
      map.addLayer(trees);
    }
    return trees;
  });

  setTheme(map, phase);
  return treesLayers;
}
