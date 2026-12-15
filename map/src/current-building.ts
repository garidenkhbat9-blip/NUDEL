import type { FeatureCollection, MultiPolygon } from 'geojson';
import type { GeoJSONSource, Map, MapGeoJSONFeature } from 'maplibre-gl';
import { expandPiece, footprintAt, polygonContains, polygonsOf, type Coordinate, type Rings } from './buildings/building-footprint';
import { buildingBase, buildingHeight } from './buildings/building-style';
import type { LiveFix } from './current-location-source';

export const BUILDING_LAYER = 'runub-building-base';
const HIGHLIGHT_ID = 'nudel-current-building';
const HIGHLIGHT_COLOR = '#F5CB74';
/** A weaker fix cannot tell which building contains the user. */
const MAX_ACCURACY_METERS = 30;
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
  let fix: LiveFix | null = null;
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
  function evaluate() {
    if (!fix || fix.accuracy > MAX_ACCURACY_METERS) { setInside(false); return; }
    const point: Coordinate = [fix.longitude, fix.latitude];
    const hit = buildingsAt(map, point)
      .sort((a, b) => buildingHeight(b.properties) - buildingHeight(a.properties))[0];
    // Off screen or between tiles nothing is rendered; trust the known footprint meanwhile.
    if (!hit) { setInside(footprint.some(polygon => polygonContains(polygon, point))); return; }

    const tiles = hit.id === undefined ? [] : map.querySourceFeatures(hit.source, {
      sourceLayer: hit.sourceLayer, filter: ['==', ['id'], hit.id],
    });
    let pieces = footprintAt(tiles.map(tile => polygonsOf(tile.geometry)), point);
    if (!pieces.length) pieces = footprintAt([polygonsOf(hit.geometry)], point);
    footprint = pieces.map(piece => piece.polygon);
    const nextKey = JSON.stringify([hit.id, hit.properties.render_height, footprint]);
    if (nextKey !== key) {
      key = nextKey;
      data = {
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
      };
      (map.getSource(HIGHLIGHT_ID) as GeoJSONSource | undefined)?.setData(data);
    }
    attach();
    setInside(true);
  }
  // A fix can arrive before its building tile does, or while it is off screen.
  function scheduleCheck() {
    if (!fix || recheck !== undefined) return;
    recheck = window.setTimeout(() => { recheck = undefined; evaluate(); }, 400);
  }
  function tilesChanged(event: { sourceId?: string; isSourceLoaded?: boolean }) {
    if (event.sourceId === 'openmaptiles' && event.isSourceLoaded) scheduleCheck();
  }
  map.on('moveend', scheduleCheck);
  map.on('sourcedata', tilesChanged);
  return {
    setFix(next: LiveFix | null) { fix = next; evaluate(); },
    styleLoaded: attach,
    dispose() {
      clearInterval(pulse);
      clearTimeout(recheck);
      map.off('moveend', scheduleCheck);
      map.off('sourcedata', tilesChanged);
    },
  };
}
