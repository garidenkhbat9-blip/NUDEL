# Neon city styling

Neon has independent Day/Night materials and lighting. Normal's existing theme
tokens, generated styles, building assignments and detail fades are preserved.

## Sources to edit

- `src/environment-theme.ts`: `NEON_DAY_FAMILIES`, `NEON_NIGHT_FAMILIES`, and the
  `neon-day` / `neon-night` entries define the palette and lighting. Family names
  are stable identities shared with cached crowns, not literal color names.
- `src/environment-style.ts`: existing road casings receive soft cyan edges on
  motorway, trunk, primary and secondary roads. Asphalt fills, road widths,
  filters and bridge/tunnel ordering remain intact. Water and parks use the
  theme palette. All Neon paint values reset when Normal is selected.
- `src/buildings/building-facades.ts`: windows, selected roof/corner accents and
  a single belt on selected tall buildings use the existing procedural wall
  shader. Neon windows mix cyan and ivory by building, with more cyan on towers.
  No bloom pass or per-window geometry is added.
- `src/buildings/building-lod.ts`: Neon windows fade in over zoom 13.6–16.4;
  Normal retains 14–16.8. Detail density still fades over 14.8–17.3. Physical
  window dimensions never change with zoom; pixel filtering leaves a faint
  distant impression and preserves close-up panes without an upper cutoff.
- `src/buildings/building-architecture.ts`: passes the active Neon flag to LOD
  weights. Theme changes update uniforms without rebuilding geometry.

Native full-height building bodies and 18 cm roof caps stay opaque at every
supported 3D zoom. Their material colors are independent of detail LOD. Optional
crown geometry keeps the existing selection budget and failure fallback.

## Verification

`npm run build`

`npm run test:map -- tests/neon-visual.spec.ts tests/environment.spec.ts tests/facade-render.spec.ts tests/building-lod.spec.ts tests/environment-integration.spec.ts tests/map.spec.ts --headed --output test-results/neon-final`

The visual test captures Normal Day, Neon Day and Neon Night at zooms 14.5, 16,
and 18, plus the Tuul River. It records errors, building draw calls and repeated
Normal/Neon orbit timings in `observations.json`. Other tests cover pixel-sized
windows, close-up retention, crown distance fades, missing optional geometry,
Auto time boundaries, style reloads, Hex, 3D and Center controls.

Glow is deliberately simulated with color, filtered accents and existing
materials. There is no screen-space bloom. Low-end/mobile GPU performance and
unusual OSM roof shapes remain useful targets for future device-specific checks.

## Recorded checks (2026-10-27)

- Production build passed; the existing large-bundle advisory remains.
- Final regression run: 16 passed, including 26 close/far camera positions,
  both Normal and Neon pixel-coverage checks, control toggles and failure fallbacks.
  The earlier first-pass run also passed all six building geometry/material tests.
- Normal generated Day/Night styles still match the source of truth unchanged.
- Repeated warmed-up desktop orbits measured roughly 16.8 ms median frame gaps
  for Normal and 16.8–16.9 ms for Neon, with comparable p95 values (33–50 ms).
  This is local browser evidence, not a mobile-device FPS guarantee.
- The enhancement renderer stayed at three draw calls. No new building meshes,
  sources or rendering passes were introduced by this change.
- Before images: `test-results/neon-before`; final regression evidence:
  `test-results/neon-final`. Final images captured after detail batches and
  arrival fades settle: `test-results/neon-reviewed`.
