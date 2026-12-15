import type { Map, GeoJSONSource } from 'maplibre-gl';
import type { FeatureCollection, Polygon } from 'geojson';
import type { BuildingArchitectureLayer } from './buildings/building-architecture';

export interface DiagnosticState {
  base: boolean; enhancements: boolean; windows: boolean; roofs: boolean;
  forest: boolean; urban: boolean;
}

/** Loaded only in Vite development with ?diagnostics=1. Never changes saved data. */
export function installDiagnostics(map: Map, architecture: () => BuildingArchitectureLayer | undefined) {
  const state: DiagnosticState = { base: true, enhancements: true, windows: true, roofs: true, forest: true, urban: true };
  const panel = document.createElement('details');
  panel.id = 'runub-diagnostics'; panel.open = true;
  panel.style.cssText = 'position:absolute;z-index:10;top:100px;right:16px;width:230px;padding:12px;background:#102035ed;color:#eef5ff;font:12px system-ui;border:1px solid #637b94;border-radius:8px';
  panel.innerHTML = '<summary>Developer diagnostics</summary>';
  const apply = () => {
    const visibility = (ids: string[], visible: boolean) => ids.forEach(id => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    });
    visibility(['runub-building-base'], state.base);
    visibility(['runub-architecture'], state.enhancements);
    visibility(['runub-building-roof'], state.roofs);
    visibility(['runub-forest-trees'], state.forest);
    visibility(['runub-trees'], state.urban);
    architecture()?.setDiagnosticDetails(state);
    map.triggerRepaint();
  };
  const inputs = new globalThis.Map<string, HTMLInputElement>();
  for (const key of Object.keys(state) as (keyof DiagnosticState)[]) {
    const label = document.createElement('label'); label.style.display = 'block';
    const input = document.createElement('input'); input.type = 'checkbox'; input.checked = true;
    input.onchange = () => { state[key] = input.checked; apply(); };
    label.append(input, ` ${key}`); panel.append(label); inputs.set(key, input);
  }
  const originalData = new globalThis.Map<string, FeatureCollection>();
  const treeSource = async (kind: 'all' | 'osm' | 'generated' | 'scatter' | 'none') => {
    for (const [id, file] of [['runub-forest-source', 'runub-forest'], ['runub-urban-green-source', 'runub-trees']]) {
      if (!originalData.has(id)) {
        const response = await fetch(`/data/${file}.geojson`, { cache: 'no-store' });
        if (!response.ok) throw Error(`Tree diagnostic fetch failed: ${file}`);
        originalData.set(id, await response.json());
      }
      const data = originalData.get(id)!;
      const features = data.features.filter(f => kind === 'all' ||
        (kind === 'scatter' && f.geometry.type !== 'Point') ||
        (kind === 'osm' && f.geometry.type === 'Point' && f.properties?.source === 'osm-tree') ||
        (kind === 'generated' && f.geometry.type === 'Point' && f.properties?.source !== 'osm-tree'));
      (map.getSource(id) as GeoJSONSource | undefined)?.setData({ ...data, features });
    }
  };
  const select = document.createElement('select');
  for (const kind of ['all', 'osm', 'generated', 'scatter', 'none']) {
    const option = document.createElement('option'); option.value = kind; option.textContent = `Trees: ${kind}`; select.append(option);
  }
  select.onchange = () => void treeSource(select.value as Parameters<typeof treeSource>[0]); panel.append(select);

  let collecting = false;
  const ring: number[][] = [];
  const output = document.createElement('textarea'); output.rows = 4; output.style.width = '100%';
  output.placeholder = 'Select boundary vertices, then copy the validated GeoJSON polygon.';
  const preview = () => {
    const coordinates = ring.length >= 3 ? [[...ring, ring[0]]] : [];
    const polygon: Polygon = { type: 'Polygon', coordinates };
    const data: FeatureCollection = { type: 'FeatureCollection', features: ring.length >= 3
      ? [{ type: 'Feature', properties: {}, geometry: polygon }] : [] };
    if (!map.getSource('dev-tree-mask')) {
      map.addSource('dev-tree-mask', { type: 'geojson', data });
      map.addLayer({ id: 'dev-tree-mask', type: 'fill', source: 'dev-tree-mask', paint: { 'fill-color': '#ff65bc', 'fill-opacity': .25, 'fill-outline-color': '#ff65bc' } });
    } else (map.getSource('dev-tree-mask') as GeoJSONSource).setData(data);
    output.value = ring.length >= 3 ? JSON.stringify(polygon) : JSON.stringify(ring);
  };
  const button = document.createElement('button'); button.textContent = 'Select open-area boundary';
  button.onclick = () => {
    collecting = !collecting; document.documentElement.dataset.selectingTreeMask = String(collecting);
    button.textContent = collecting ? 'Finish boundary' : 'Select open-area boundary';
    map.getCanvas().style.cursor = collecting ? 'crosshair' : '';
  };
  const reset = document.createElement('button'); reset.textContent = 'Reset boundary';
  reset.onclick = () => { ring.length = 0; preview(); };
  panel.append(button, reset, output); document.body.append(panel);
  const clicked = (event: { lngLat: { lng: number; lat: number } }) => {
    if (!collecting) return;
    ring.push([+event.lngLat.lng.toFixed(7), +event.lngLat.lat.toFixed(7)]); preview();
  };
  map.on('click', clicked);
  const api = { state, set: (patch: Partial<DiagnosticState>) => {
    Object.assign(state, patch); inputs.forEach((input, key) => { input.checked = state[key as keyof DiagnosticState]; }); apply();
  }, treeSource, polygon: () => output.value, apply };
  Object.assign(window, { runubDiagnostics: api });
  return api;
}
