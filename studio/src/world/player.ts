import type { Map as MlMap } from "maplibre-gl";
import { ObjectsLayer } from "./objects/objects-layer";
import { ModelCache } from "./objects/asset-loader";
import { readPublishedWorld, type PublishedWorld } from "./published";

export { readPublishedWorld };

/** Keep the NUDEL map's own GPS pin above the placed objects. */
const ABOVE = "nudel-current-location";

/**
 * Shows a published world on the NUDEL map (the map loads this only when a world was published):
 * the placed objects and modules, drawn and timed exactly as in the Studio, but view-only.
 * Hidden buildings are cut out of the map tiles separately, before the map draws them.
 */
export function mountPublishedWorld(map: MlMap, world: PublishedWorld, base: string): () => void {
  const cache = new ModelCache(async (id) => {
    const asset = world.assets[id];
    if (!asset) return undefined;
    const response = await fetch(base + asset.file);
    if (!response.ok) throw new Error(`World model ${response.status}: ${asset.file}`);
    return response.blob();
  });
  const layer = new ObjectsLayer(cache);
  layer.onModelError = (object, error) => console.warn(`[NUDEL world] «${object.name}» could not load`, error);
  // Added as soon as the style accepts layers (isStyleLoaded() stays false while e.g. a sprite
  // fails), and again after any style switch drops it.
  const add = () => {
    if (map.getLayer(layer.id)) return;
    try { map.addLayer(layer, map.getLayer(ABOVE) ? ABOVE : undefined); } catch { return; }
    layer.sync(world.objects, null);
  };
  add();
  map.on("styledata", add);
  // Schedules (opening hours, show times) are checked again every half minute.
  const timer = window.setInterval(() => layer.sync(world.objects, null), 30_000);
  return () => {
    window.clearInterval(timer);
    map.off("styledata", add);
    if (map.getLayer(layer.id)) map.removeLayer(layer.id);
  };
}
