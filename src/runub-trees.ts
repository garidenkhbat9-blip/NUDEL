import type { Map as MapLibreMap } from "maplibre-gl";
import { TreesLayer, setTheme } from "maplibre-landmarks";

export type RunUBPhase = "day" | "dawn" | "dusk" | "night";

export function applyRunUBTrees(map: MapLibreMap, phase: RunUBPhase) {
  const sourceId = "runub-safe-trees";
  const helperId = "runub-safe-tree-source-active";
  const layerId = "runub-trees";

  if (map.getLayer(layerId)) {
    map.removeLayer(layerId);
  }

  if (!map.getSource(sourceId)) {
    map.addSource(sourceId, {
      type: "geojson",
      data: "/data/runub-trees.geojson",
      attribution: "© OpenStreetMap contributors",
    });
  }

  if (!map.getLayer(helperId)) {
    map.addLayer({
      id: helperId,
      type: "circle",
      source: sourceId,
      paint: {
        "circle-radius": 1,
        "circle-opacity": 0,
      },
    });
  }

  const firstLabelId = map
    .getStyle()
    .layers?.find((layer) => layer.type === "symbol")?.id;
  const trees = new TreesLayer({
    id: layerId,
    source: sourceId,
    sourceLayers: { points: "", polygons: "", water: "" },
    scatter: false,
    density: 1,
    minZoom: 15,
    fullDensityZoom: 16,
    maxTrees: 1400,
    lodDistanceM: 180,
    thinBeyondM: 300,
    farCutoff: true,
    riseMs: 0,
    wind: { strength: 0, directionDeg: 250, fps: 0 },
    season: "auto",
    snow: true,
  });

  if (firstLabelId) {
    map.addLayer(trees, firstLabelId);
  } else {
    map.addLayer(trees);
  }

  setTheme(map, phase);
  return trees;
}
