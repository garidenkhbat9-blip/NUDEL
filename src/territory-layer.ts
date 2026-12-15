import type { GeoJSONSource, Map } from 'maplibre-gl';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import type { EnvironmentKey } from './environment-theme';

const SOURCE_ID = 'nudel-territory';
const FILL_ID = 'nudel-territory-fill';
const LINE_ID = 'nudel-territory-line';
const FRESH_FILL_ID = 'nudel-territory-fresh-fill';
const FRESH_LINE_ID = 'nudel-territory-fresh-line';

const MINT = '#70E4C4';
const GOLD = '#F5CB74';
const FRESH_MS = 2000;
const FRESH_FILL_PEAK = .55;
const FRESH_LINE_PEAK = 1;

type TerritoryProperties = { fresh: boolean };
type TerritoryData = FeatureCollection<Polygon, TerritoryProperties>;
type Look = { fill: number; line: string; lineOpacity: number; blur: number };

// Mint stays the territory colour in every mode; only contrast is tuned to the ground.
const LOOKS: Record<EnvironmentKey, Look> = {
  'normal-day': { fill: .22, line: '#4FCBA9', lineOpacity: .85, blur: 0 },
  'normal-night': { fill: .18, line: MINT, lineOpacity: .7, blur: 0 },
  'neon-day': { fill: .2, line: '#4FCBA9', lineOpacity: .85, blur: .3 },
  'neon-night': { fill: .2, line: MINT, lineOpacity: .8, blur: .6 },
};

const empty = (): TerritoryData => ({ type: 'FeatureCollection', features: [] });

/**
 * Owned H3 territory, drawn under roads and buildings so it never covers the
 * street network, the city or the GPS marker. Cells come from the mobile app;
 * h3-js loads only once the first territory message arrives.
 */
export function installTerritory(map: Map, themeKey: () => EnvironmentKey) {
  let data = empty();
  let styleReady = map.isStyleLoaded();
  let glow = 0;
  let glowStarted = 0;
  let glowTimer: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /** Under the first road layer: roads, buildings, route and marker all stay on top. */
  function beforeId() {
    const layers = map.getStyle().layers;
    return layers.find(layer => 'source-layer' in layer && layer['source-layer'] === 'transportation')?.id
      ?? (map.getLayer('runub-building-shadow') ? 'runub-building-shadow' : undefined)
      ?? layers.find(layer => layer.type === 'symbol')?.id;
  }

  function setFreshStrength(strength: number) {
    if (!map.getLayer(FRESH_FILL_ID)) return;
    map.setPaintProperty(FRESH_FILL_ID, 'fill-opacity', FRESH_FILL_PEAK * strength);
    map.setPaintProperty(FRESH_LINE_ID, 'line-opacity', FRESH_LINE_PEAK * strength);
  }

  function applyTheme() {
    if (!map.getLayer(FILL_ID)) return;
    const look = LOOKS[themeKey()];
    map.setPaintProperty(FILL_ID, 'fill-opacity', look.fill);
    map.setPaintProperty(LINE_ID, 'line-color', look.line);
    map.setPaintProperty(LINE_ID, 'line-opacity', look.lineOpacity);
    map.setPaintProperty(LINE_ID, 'line-blur', look.blur);
  }

  function addLayers() {
    if (!styleReady || !data.features.length) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (source) { source.setData(data); return; }
    map.addSource(SOURCE_ID, { type: 'geojson', data, tolerance: 0 });
    const before = beforeId();
    const look = LOOKS[themeKey()];
    const fresh = ['==', ['get', 'fresh'], true] as ['==', ['get', string], boolean];
    map.addLayer({ id: FILL_ID, type: 'fill', source: SOURCE_ID,
      paint: { 'fill-color': MINT, 'fill-opacity': look.fill, 'fill-antialias': true } }, before);
    map.addLayer({ id: LINE_ID, type: 'line', source: SOURCE_ID,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': look.line, 'line-opacity': look.lineOpacity, 'line-blur': look.blur,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, .4, 15, .8, 18, 1.4] } }, before);
    map.addLayer({ id: FRESH_FILL_ID, type: 'fill', source: SOURCE_ID, filter: fresh,
      paint: { 'fill-color': GOLD, 'fill-opacity': FRESH_FILL_PEAK * glow,
        'fill-opacity-transition': { duration: 0 } } }, before);
    map.addLayer({ id: FRESH_LINE_ID, type: 'line', source: SOURCE_ID, filter: fresh,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': GOLD, 'line-opacity': FRESH_LINE_PEAK * glow,
        'line-opacity-transition': { duration: 0 }, 'line-blur': 1.5,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 15, 2.5, 18, 4] } }, before);
  }

  function stopGlow() {
    clearTimeout(glowTimer);
    glowTimer = undefined;
    glowStarted = 0;
    glow = 0;
    setFreshStrength(0);
  }

  /** Gold for two seconds, easing back into the mint underneath. */
  function startGlow() {
    stopGlow();
    glow = 1;
    setFreshStrength(1);
    if (reduced.matches) {
      glowTimer = setTimeout(stopGlow, FRESH_MS);
      return;
    }
    glowStarted = performance.now();
    const step = () => {
      if (!glowStarted) return;
      const t = Math.min(1, (performance.now() - glowStarted) / FRESH_MS);
      // Hold the glow, then fade over the last part of the two seconds.
      const fade = Math.max(0, (t - .35) / .65);
      glow = 1 - fade * fade * (3 - 2 * fade);
      setFreshStrength(glow);
      if (t < 1) glowTimer = setTimeout(step, 33);
      else stopGlow();
    };
    glowTimer = setTimeout(step, 33);
  }

  async function setTerritory(cells: readonly string[], fresh: readonly string[]) {
    const current = ++request;
    const { cellToBoundary, isValidCell } = await import('h3-js');
    if (current !== request) return;
    const freshSet = new Set(fresh);
    const seen = new Set<string>();
    const features: Feature<Polygon, TerritoryProperties>[] = [];
    for (const cell of cells) {
      if (seen.has(cell) || !isValidCell(cell)) continue;
      seen.add(cell);
      const ring = cellToBoundary(cell, true);
      ring.push(ring[0]);
      features.push({ type: 'Feature', properties: { fresh: freshSet.has(cell) },
        geometry: { type: 'Polygon', coordinates: [ring] } });
    }
    data = { type: 'FeatureCollection', features };
    if (!features.length) {
      stopGlow();
      (map.getSource(SOURCE_ID) as GeoJSONSource | undefined)?.setData(data);
      return;
    }
    addLayers();
    if (features.some(feature => feature.properties.fresh)) startGlow();
    else stopGlow();
  }

  function styleLoading() { if (!map.isStyleLoaded()) styleReady = false; }
  function styleLoaded() {
    styleReady = true;
    addLayers();
    setFreshStrength(glow);
  }
  map.on('styledataloading', styleLoading);
  map.on('style.load', styleLoaded);

  map.once('remove', () => {
    // The map is gone: cancel pending work without touching its style.
    request += 1;
    glowStarted = 0;
    clearTimeout(glowTimer);
    map.off('styledataloading', styleLoading);
    map.off('style.load', styleLoaded);
  });

  return {
    setTerritory: (cells: readonly string[], fresh: readonly string[]) => {
      void setTerritory(cells, fresh).catch(error => console.warn('[NUDEL territory unavailable]', error));
    },
    applyTheme,
  };
}
