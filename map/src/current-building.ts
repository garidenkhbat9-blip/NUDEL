import type { FeatureCollection, MultiPolygon } from 'geojson';
import type { GeoJSONSource, Map, MapGeoJSONFeature } from 'maplibre-gl';
import { expandPiece, footprintAt, polygonContains, polygonsOf, type Coordinate, type Rings } from './buildings/building-footprint';
import { buildingBase, buildingHeight } from './buildings/building-style';
import type { LiveFix } from './current-location-source';
import { addFix, chooseBuilding, NO_FIX_MS, weightedPosition, type HistoryEntry } from './building-choice';

export const BUILDING_LAYER = 'runub-building-base';
const HIGHLIGHT_ID = 'nudel-current-building';
const HIGHLIGHT_COLOR = '#F5CB74';
/** Clears the rendered walls and roof cap, so the two surfaces never flicker. */
const CLEARANCE_METERS = .6;
const PULSE_MS = 4200;
const STEP_MS = 100;

/** Rendered buildings whose footprint, not just their tilted 3D silhouette, contains the point. */
export function buildingsAt(map: Map, point: Coordinate, screen = map.project(point)): MapGeoJSONFeature[] {
  if (!map.getLayer(BUILDING_LAYER) || map.getLayoutProperty(BUILDING_LAYER, 'visibility') === 'none') return [];
  return map.queryRenderedFeatures(screen, { layers: [BUILDING_LAYER] })
    .filter(feature => polygonsOf(feature.geometry).some(polygon => polygonContains(polygon, point)));
}

/** Softly lights the building the user is inside. Paint and data only; no camera or theme changes. */
export function createBuildingHighlight(map: Map, onChange: (inside: boolean) => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let data: FeatureCollection<MultiPolygon> = { type: 'FeatureCollection', features: [] };
  let footprint: Rings[] = [];
  let key = '';
  let history: HistoryEntry[] = [];
  /** The lit building's id, null when none. */
  let chosen: string | null = null;
  /** What to draw for each building seen recently, by id. */
  const seen = new globalThis.Map<string, { data: FeatureCollection<MultiPolygon>; footprint: Rings[]; key: string }>();
  let noFix: number | undefined;
  let inside = false;
  let level = 0;
  let pulse: number | undefined;
  let recheck: number | undefined;

  function attach() {
    if (!data.features.length || !map.getLayer(BUILDING_LAYER)) return;
    if (!map.getSource(HIGHLIGHT_ID)) map.addSource(HIGHLIGHT_ID, { type: 'geojson', data, tolerance: 0 });
    if (!map.getLayer(HIGHLIGHT_ID)) map.addLayer({
      id: HIGHLIGHT_ID,
      type: 'fill-extrusion',
      source: HIGHLIGHT_ID,
      paint: {
        'fill-extrusion-color': HIGHLIGHT_COLOR,
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-opacity': 0,
        'fill-extrusion-opacity-transition': { duration: 0 },
        'fill-extrusion-vertical-gradient': false,
      },
    }, map.getStyle().layers.find(layer => layer.type === 'symbol')?.id);
  }
  function animate() {
    const shown = inside && map.getLayer(BUILDING_LAYER)
      && map.getLayoutProperty(BUILDING_LAYER, 'visibility') !== 'none';
    level = reduced.matches ? Number(!!shown) : Math.max(0, Math.min(1, level + (shown ? .15 : -.2)));
    if (map.getLayer(HIGHLIGHT_ID) && !document.hidden) {
      const wave = reduced.matches ? .5 : (1 - Math.cos(performance.now() / PULSE_MS * Math.PI * 2)) / 2;
      map.setPaintProperty(HIGHLIGHT_ID, 'fill-extrusion-opacity', level * (.55 + .25 * wave));
    }
    if (inside || level > 0) return;
    clearInterval(pulse);
    pulse = undefined;
    data = { type: 'FeatureCollection', features: [] };
    key = '';
    (map.getSource(HIGHLIGHT_ID) as GeoJSONSource | undefined)?.setData(data);
  }
  function setInside(next: boolean) {
    if (next && pulse === undefined) pulse = window.setInterval(animate, STEP_MS);
    if (next === inside) return;
    inside = next;
    if (!next) footprint = [];
    onChange(next);
  }
  /**
   * The building containing a point: its id, null for open ground, or
   * undefined when the map cannot tell (tiles missing, off screen, 3D off).
   */
  function locate(point: Coordinate): string | null | undefined {
    if (!map.getLayer(BUILDING_LAYER) || map.getLayoutProperty(BUILDING_LAYER, 'visibility') === 'none') return undefined;
    const hit = buildingsAt(map, point)
      .sort((a, b) => buildingHeight(b.properties) - buildingHeight(a.properties))[0];
    if (!hit) {
      // Off screen or between tiles nothing is rendered; trust the known footprint meanwhile.
      if (chosen !== null && footprint.some(polygon => polygonContains(polygon, point))) return chosen;
      const screen = map.project(point);
      const canvas = map.getCanvas();
      const onScreen = screen.x >= 0 && screen.y >= 0 && screen.x <= canvas.clientWidth && screen.y <= canvas.clientHeight;
      return onScreen ? null : undefined;
    }
    const tiles = hit.id === undefined ? [] : map.querySourceFeatures(hit.source, {
      sourceLayer: hit.sourceLayer, filter: ['==', ['id'], hit.id],
    });
    let pieces = footprintAt(tiles.map(tile => polygonsOf(tile.geometry)), point);
    if (!pieces.length) pieces = footprintAt([polygonsOf(hit.geometry)], point);
    const polygons = pieces.map(piece => piece.polygon);
    const id = hit.id !== undefined ? `id:${hit.id}` : `shape:${JSON.stringify(polygons[0] ?? [])}`;
    const nextKey = JSON.stringify([hit.id, hit.properties.render_height, polygons]);
    if (seen.get(id)?.key !== nextKey) {
      seen.delete(id);
      seen.set(id, {
        key: nextKey,
        footprint: polygons,
        data: {
          type: 'FeatureCollection',
          features: [{
            type: 'Feature',
            properties: {
              base: buildingBase(hit.properties),
              height: buildingHeight(hit.properties) + CLEARANCE_METERS,
            },
            geometry: {
              type: 'MultiPolygon',
              coordinates: pieces.map(piece => expandPiece(piece, CLEARANCE_METERS)),
            },
          }],
        },
      });
      // Only the last few buildings are worth remembering.
      while (seen.size > 16) seen.delete(seen.keys().next().value!);
    }
    return id;
  }
  function show(id: string | null) {
    chosen = id;
    const shape = id === null ? undefined : seen.get(id);
    if (!shape) { chosen = null; setInside(false); return; }
    footprint = shape.footprint;
    if (shape.key !== key) {
      key = shape.key;
      data = shape.data;
      (map.getSource(HIGHLIGHT_ID) as GeoJSONSource | undefined)?.setData(data);
    }
    attach();
    setInside(true);
  }
  /** Re-decides from the history; a new fix is added first. */
  function evaluate(fix?: LiveFix) {
    if (fix) history = addFix(history, { ...fix, building: undefined });
    const latest = history.at(-1);
    const point = weightedPosition(history);
    if (latest && point) {
      const building = locate(point);
      // A recheck can fill in what was unknown, never overrule what was seen.
      if (fix || latest.building === undefined) latest.building = building;
    }
    show(chooseBuilding(history, chosen, Date.now()));
    clearTimeout(noFix);
    noFix = chosen === null ? undefined : window.setTimeout(() => evaluate(), NO_FIX_MS + 100);
  }
  // A fix can arrive before its building tile does, or while it is off screen.
  function scheduleCheck() {
    if (!history.length || recheck !== undefined) return;
    recheck = window.setTimeout(() => { recheck = undefined; evaluate(); }, 400);
  }
  function tilesChanged(event: { sourceId?: string; isSourceLoaded?: boolean }) {
    if (event.sourceId === 'openmaptiles' && event.isSourceLoaded) scheduleCheck();
  }
  map.on('moveend', scheduleCheck);
  map.on('sourcedata', tilesChanged);
  return {
    setFix(next: LiveFix | null) {
      if (next) { evaluate(next); return; }
      // No usable position (vague, stale, denied or hidden): off now; history stays for the next fix.
      clearTimeout(noFix);
      noFix = undefined;
      show(null);
    },
    styleLoaded: attach,
    dispose() {
      clearInterval(pulse);
      clearTimeout(recheck);
      clearTimeout(noFix);
      map.off('moveend', scheduleCheck);
      map.off('sourcedata', tilesChanged);
    },
  };
}
