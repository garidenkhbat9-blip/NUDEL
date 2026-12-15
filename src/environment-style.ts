import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { ENVIRONMENT_THEMES, type EnvironmentKey } from './environment-theme.ts';
import { buildingColorExpression } from './buildings/building-style.ts';

const category: ExpressionSpecification = ['coalesce', ['get', 'class'], ''];
const subtype: ExpressionSpecification = ['coalesce', ['get', 'subclass'], ''];

// OpenFreeMap's live tiles: parks/gardens are landcover grass subclasses,
// forests are landcover wood; park contains protected-area boundaries too.
// Keep these semantics shared between the offline generator and live switching.
export function environmentPaint(layer: LayerSpecification, key: EnvironmentKey): Record<string, unknown> {
  const t = ENVIRONMENT_THEMES[key];
  const neon = key.startsWith('neon');
  const night = key.endsWith('night');
  const source = 'source-layer' in layer ? layer['source-layer'] : '';
  const id = layer.id;
  if (layer.type === 'background') return { 'background-color': t.ground.base };
  if (layer.type === 'fill') {
    if (source === 'landcover') {
      return {
        'fill-pattern': null,
        'fill-color': ['match', category,
          'wood', ['match', subtype, 'forest', t.green.forest, t.green.wood],
          'grass', ['match', subtype,
            ['park', 'recreation_ground', 'village_green'], t.green.park,
            ['garden', 'flowerbed'], t.green.garden,
            ['meadow', 'grassland'], t.green.meadow,
            ['scrub', 'heath'], t.green.scrub, t.green.grass],
          'wetland', t.green.wetland, 'sand', t.ground.dry, 'ice', t.ground.ice,
          'farmland', t.green.meadow, 'rock', t.ground.soil, t.ground.alternate],
        'fill-opacity': .92,
      };
    }
    if (source === 'park') return {
      'fill-color': t.green.park,
      // A legal protected boundary is not evidence of uniform grass/forest.
      'fill-opacity': ['match', category, ['national_park', 'nature_reserve', 'protected_area'], .08, .65],
      'fill-outline-color': t.green.wood,
    };
    if (source === 'landuse') return {
      'fill-color': ['match', category,
        ['residential', 'suburb', 'neighbourhood'], t.ground.alternate,
        ['cemetery'], t.green.meadow,
        ['track'], t.ground.soil,
        ['pitch', 'playground'], t.ground.recreation ?? t.ground.dry,
        t.ground.urban],
      'fill-opacity': .7,
    };
    if (source === 'water') return {
      'fill-color': ['match', category, ['pond', 'basin', 'swimming_pool'], t.water.pond,
        ['ocean', 'lake'], t.water.deep, t.water.river],
      'fill-outline-color': t.water.shore, 'fill-opacity': 1,
    };
    if (source === 'transportation') return {
      'fill-pattern': null,
      'fill-color': ['case', ['==', ['get', 'surface'], 'unpaved'], t.ground.soil, t.road.pedestrian],
      'fill-opacity': 1,
    };
    if (source === 'aeroway') return { 'fill-color': t.road.secondary, 'fill-opacity': .8 };
    if (id === 'building') return { 'fill-color': buildingColorExpression(key), 'fill-outline-color': t.buildingOutline ?? t.ground.soil };
  }
  if (layer.type === 'line') {
    if (source === 'transportation') {
      const casing = id.includes('casing');
      const hatching = id.includes('hatching');
      // Reuse existing road casings, below their asphalt fills. Only arterial
      // edges glow; widths, bridge/tunnel order and pedestrian paths stay intact.
      const arterial: ExpressionSpecification = ['match', category, ['motorway', 'trunk', 'primary', 'secondary'], true, false];
      return {
        'line-color': hatching ? t.road.marking : casing
          ? (neon ? ['case', arterial, night ? '#69DBED' : '#64CBDD', t.road.casing] : t.road.casing) : [
          'case', ['==', ['get', 'surface'], 'unpaved'], t.ground.soil,
          ['match', category,
            ['motorway', 'trunk', 'primary'], t.road.major,
            ['secondary', 'tertiary'], t.road.secondary,
            ['path', 'pedestrian', 'pier', 'steps'], t.road.pedestrian,
            ['rail', 'transit'], t.road.rail, t.road.residential],
        ],
        'line-opacity': neon && casing
          ? ['interpolate', ['linear'], ['zoom'], 12, .30, 16, night ? .88 : .75, 19, night ? .82 : .68]
          : casing ? .75 : hatching ? .5 : .95,
        'line-blur': neon && casing ? (night ? .55 : .3) : 0,
      };
    }
    if (source === 'waterway') return { 'line-color': t.water.river, 'line-opacity': .9 };
    if (source === 'park') return { 'line-color': t.green.wood, 'line-opacity': .25 };
    if (source === 'aeroway') return { 'line-color': t.road.secondary };
    if (source === 'boundary') return { 'line-color': t.text.primary, 'line-opacity': .25 };
  }
  if (layer.type === 'symbol' && layer.layout?.['text-field'] !== undefined) return {
    'text-color': source === 'waterway' || source === 'water_name' ? t.text.water : t.text.primary,
    'text-halo-color': t.text.halo, 'text-halo-width': 1,
  };
  if (layer.type === 'fill-extrusion' && id === 'building-3d') return { 'fill-extrusion-color': buildingColorExpression(key) };
  return {};
}

export function styleEnvironment(original: StyleSpecification, key: EnvironmentKey): StyleSpecification {
  const style = structuredClone(original);
  // Include real landuse classes omitted by the original Liberty layer list.
  // These stay BELOW fine-grained green landcover, roads, water and buildings.
  if (!style.layers.some(layer => layer.id === 'runub-landuse-other')) {
    const index = style.layers.findIndex(layer => layer.id === 'landcover_wood');
    style.layers.splice(Math.max(1, index), 0, {
      id: 'runub-landuse-other', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse',
      filter: ['match', category, ['commercial', 'industrial', 'retail', 'garages', 'university', 'college', 'kindergarten', 'library', 'playground', 'stadium', 'bus_station'], true, false],
    });
  }
  for (const layer of style.layers) {
    if (layer.id === 'landuse_residential') delete layer.maxzoom;
    const patch = environmentPaint(layer, key);
    if (!Object.keys(patch).length) continue;
    const paint: Record<string, unknown> = { ...('paint' in layer ? layer.paint : {}), ...patch };
    for (const [property, value] of Object.entries(paint)) if (value === null) delete paint[property];
    Object.assign(layer, { paint });
  }
  style.name = `RunUB ${key}`;
  style.center = [106.9176, 47.9189];
  style.zoom = 14;
  return style;
}
