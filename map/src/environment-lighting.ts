import type { Map } from 'maplibre-gl';
import { THEMES as LANDMARK_THEMES, setTheme } from 'maplibre-landmarks';
import { ENVIRONMENT_THEMES, type EnvironmentKey, type Phase, type VisualMode } from './environment-theme';
import { installMountains } from './terrain/mountains';
import { installTuulRiver } from './tuul-river';

// maplibre-landmarks 0.6 exposes ThemeValues and its mutable THEMES registry.
// Its public setTheme refreshes every scene's light rig and each tree's foliage
// uniforms, including same-phase changes. No private renderer/scene access.
export function applyEnvironmentLighting(map: Map, key: EnvironmentKey): void {
  const [visual, phase] = key.split('-') as [VisualMode, Phase];
  for (const time of ['day', 'night'] as const) {
    const values = ENVIRONMENT_THEMES[`${visual}-${time}`].lighting.shared;
    Object.assign(LANDMARK_THEMES[time], values, { palette: { ...values.palette } });
  }
  // The Tuul's water and red bridges (before setTheme, so they get this phase's palette too).
  installTuulRiver(map);
  setTheme(map, phase);
  const { lighting, atmosphere } = ENVIRONMENT_THEMES[key];
  map.setLight({ anchor: 'map', color: lighting.color, intensity: lighting.intensity, position: lighting.position });
  map.setSky({
    'sky-color': atmosphere.sky, 'horizon-color': atmosphere.horizon,
    'fog-color': atmosphere.fog, 'fog-ground-blend': atmosphere.groundBlend,
    'horizon-fog-blend': .7,
  });
  // The mountains around the city, shaded for this phase (added once, kept across style swaps).
  installMountains(map, phase === 'night');
}
