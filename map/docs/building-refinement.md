# RunUB building refinement

Historical implementation notes. See [city-wide styling](building-city-styling.md) for current coverage, tier rules and roof opacity.

## Hybrid facade restoration (2026-10-26)

Roof tint follow-up: `runub-building-roof` is a native MapLibre fill-extrusion
layer using the same vector source. Its base equals the original building height
and its top is 18 cm higher, so it is an opaque roof cap with no coplanar top face.
It appears from zoom 15, with separate Normal/Neon Day/Night roof palettes and
height-based color steps. Concave footprints and courtyard holes remain handled
by MapLibre. It adds one native layer, with no Three.js mesh per roof or new asset.
The custom draw-call statistics below exclude this native layer. Removing both
the cap and the custom enhancements is tested to leave the original base visible.

The current implementation restores decorative facades without replacing native
building bodies. The earlier refinement notes below are historical.

- `building-style.ts`: opaque, full-height native extrusions retain shared height
  and use-based colors. Night bodies are now darker blue-gray than the roads.
- `building-facades.ts`: one shared cutout shader draws window bands, window grids,
  roof edges and Neon vertical highlights. Each wall uses only two triangles,
  regardless of the number of windows. Day uses muted glass; night uses stable
  warm/cool occupancy patterns. Glow is simulated with unlit color, without bloom,
  transparent building shells, animation loops, or extra postprocessing buffers.
- `building-architecture.ts`: cached facade geometry is merged into one draw call.
  Real wall normals place it 8 cm outside the source footprint; courtyard normals
  face into the courtyard. Depth testing/writing preserves occlusion by native
  buildings and trees. Concave/courtyard facades are supported; only convex roofs
  on buildings at least 30 m high are eligible for extra stepped silhouettes.
- Native buildings stay visible from zoom 13. Below zoom 15 the custom pass is
  hidden. Zoom 15–16.3 uses broad two-floor window bands and roof accents. From
  16.3–17.2, nearby facades progressively show individual panes; the grid decreases
  between 450 and 750 m from the map center. Distant windows suppress subpixel detail.
- At most 128 nearby buildings (64 on narrow screens) get overlays, within 1.4 km
  and screen bounds. Crowns are capped at 32/16. Complex or tile-clipped footprints
  keep their native bodies. Geometry has a 256-entry cache, cooperative 3 ms batches,
  and at most six enhancement draw calls. No new dependencies were added.
- All existing controls and tree integration are retained. Theme changes only
  update paints/material uniforms, without rebuilding geometry or tile sources.
- Building setup is idempotent: calling it again preserves the exact native base
  layer rather than removing and recreating it. Optional enhancement startup errors
  are caught independently. A regression test injects startup failure twice and
  confirms the same opaque base layer and visible buildings survive.

Validation: production build and all four Playwright tests pass, with zero browser
errors, retaining the existing large-bundle warning.
The browser tests cover theme changes, source/tree identity, LOD, camera movement,
cache reuse, idle behavior, narrow viewport, controls, and enhancement removal.
Geometry checks cover both windings, courtyard offsets and elevated bases.
Normal Day/Night and Neon Day/Night screenshots were visually inspected at the
overview and close scales, along with far/medium zoom screenshots. Far zoom was
also tested in all four themes. Removal of enhancements preserves the whole city.

In the facade restoration run before the roof-cap follow-up, zooms 14, 15.5, 17.5 and 16 returned 182,
200, 81 and 225 visible building features respectively. Enhancement preparations
used four draw calls and 912–2,660 triangles; cumulative CPU work was 9.6–70 ms,
spread across batches (maximum recorded batch 8.7 ms). Revisited views reused
cached geometry. These are preparation measurements, not FPS benchmarks.
Screenshots are under `test-results/` and are intentionally untracked. Physical
mobile GPUs and long sessions have not been benchmarked.

The roof-cap follow-up also passes all four tests with zero browser errors and
the same visible building counts. All four theme screenshots were inspected.
That run recorded 13.8–221.2 ms cumulative custom preparation and a 32.8 ms longest
batch, so the cooperative budget is not a hard limit; native cap GPU cost/FPS has
not been measured separately.

Files changed in this restoration: `src/buildings/building-facades.ts` (new),
`src/buildings/building-architecture.ts`, `src/buildings/building-style.ts`,
`tests/building-style.spec.ts`, `tests/map.spec.ts`, and this report. Existing
uncommitted changes to other project files were preserved.

Follow-up visibility hardening also updates `src/main.ts` and `tests/map.spec.ts`.
The 3D toggle remains an intentional visibility control. Native building coverage
still depends on vector-tile availability and a working WebGL context; decoration
failure is isolated from that base rendering path.

The existing footprint extraction, polygon extrusion, architectural categories,
MapLibre map, and tree integration are retained. Building bodies now belong solely
to MapLibre; the custom renderer adds small rooftop crowns and trim.

## Diagnosis

- Feature-state shortened base buildings while asynchronous replacement meshes
  were preparing. Geometry failure or lifecycle changes could expose incomplete
  buildings.
- Base heights scaled with zoom, while custom details used full heights. Missing
  height data also followed different fallback rules in the two renderers.
- Windows followed stepped tier footprints even when those tiers had not replaced
  the base body. Their orientations used a center-to-edge vector rather than the
  wall normal. This caused floating, embedded, and misaligned details.
- Up to 1,800 candidates and 12,000 window instances were processed. Idle events
  repeatedly queried features, even with no relevant content change.
- Tile content could be queried before its rendered frame. Shader warm-up also
  needed an explicit repaint to start compilation on an otherwise idle map.
- Day/night called setStyle, recreating layers and custom geometry. Dark ground,
  strong emissive windows, varied material colors, badges, and outlines added noise.

## First refinement

- One opaque native building layer, with shared numeric height/base rules and no
  feature-state dependency. Heights remain constant while zooming.
- Shared limestone, silver, blue-slate, and sage colors. Height supplies a material
  hierarchy when vector tiles have no building-use classification.
- Two-step crowns and thin continuous accent bands. No window boxes, balconies,
  replacement bodies, or decorative spheres. Courtyards, concave shapes, complex
  footprints, and tile-boundary fragments receive no custom crown.
- At most 128 nearby crowns on desktop or 64 below 700 px, five merged draw calls,
  a 256-building geometry cache, and 3 ms generation batches. Old accents remain
  until new accents are compiled. Cache and pending geometry are disposed on removal.
- Tile updates are coalesced, discovery follows rendered frames, and generation
  waits for camera movement to finish. Zoom below 15 hides accents without clearing
  their caches; native buildings remain available from zoom 13.
- Themes update paint and lighting in place. Night has brighter buildings and
  readable blue-gray ground; Neon uses restrained cyan accents. Road markings,
  building outlines, hex fills, and highway badges are quieter.
- Fresh sessions default to Normal / Auto. Explicit saved choices remain respected.

## First-pass validation

`npm run build` passes. `npm run test:map` passes two tests using headless Edge:

- Height-expression parity for missing, malformed, zero, negative, string, and
  elevated-building data.
- All Normal/Neon x Day/Night/Auto combinations; unchanged tile source and tree
  layer identities; zooms 14, 15.5, 17.5, and 16 with rotation and pitch changes;
  3D and Hex controls, runner, Center, and removal of the custom enhancement layer.
- Zero browser/map errors in the final run. Queried building counts after the
  camera moves were 182, 200, 81, and 225. Final accent statistics: 24 rooftops,
  3 draw calls, 876 triangles, and 30.1 ms cumulative CPU preparation across batches
  (including queries and merging; this is not a per-frame or FPS measurement).
- Normal/Neon Day/Night screenshots were captured under `test-results/` and
  visually inspected. The screenshots and test output are intentionally untracked.

## Restore point and limitations

Before changes, all tracked working files, including the pre-existing uncommitted
edits, were archived in `.restore/runub-before-polish-20261025-220915.zip`.
`RESTORE-HEAD.txt` records the original Git HEAD. No backup commit was required.

First-time vector tiles still depend on OpenFreeMap and the network. Accent
selection is intentionally conservative; many buildings keep a plain roof.
Generation batches are bounded, but querying/merging is synchronous. Desktop Edge
was tested; mobile hardware, every camera position, context loss, and long-session
FPS have not been exhaustively tested. The existing large-bundle Vite warning
remains, chiefly from MapLibre/Three and the tree integration.

Changed application files: `src/main.ts`, `src/buildings/building-architecture.ts`,
and the new `src/buildings/building-style.ts`. Test/support files: `package.json`,
`package-lock.json`, `.gitignore`, `playwright.config.ts`, both files in `tests/`,
and this report. Tree data and tree rendering code were not changed.

## Second refinement

The same native bodies, architectural categories, custom layer, caches, and theme
controls are retained.

- Narrowed all four material families to pearl, silver, slate, and mineral gray
  with a shared blue-gray undertone. Neon color is concentrated in roof trim.
  Native color expressions and custom material selection also agree for mixed-case
  building-use data.
- Mid-rise roofs use one low pavilion; taller roofs use two broad, proportionate
  setbacks. Crown height also respects footprint width. Category choices are
  deterministic rather than randomly selecting a decorative shape.
- Replaced the filled accent slab with a 22 cm perimeter rim, 14 cm high. Fixed
  the extrusion's old 50 cm minimum, which prevented the requested thin trim.
  No facade grids, individual windows, bloom, or extra transparent passes.
- Night uses a slightly lighter ground, quieter roads/outlines, neutral building
  lighting, and no vertical darkening of lower facades. A neutral fill light in
  the architecture scene reduces the blue cast on crowns without affecting trees.
- Discovery now queries source footprints instead of expensive rendered 3D
  hit-tests, then filters by distance and screen bounds. Both footprint processing
  and mesh generation yield at a 3 ms target; they pause during camera movement.
- Tile events are consumed after rendering, including individual tile arrivals
  that do not carry `sourceDataType`. Idle notifications do not schedule discovery.
  Coalescing and camera debounce are reduced to 16 ms. Shader warm-up happens once
  per context; cached pans reuse the same shaders and geometry.
- Geometry cache keys include height, base, and material. Resizing recalculates
  the visible selection and desktop/mobile limit. The existing 128/64 roof limits,
  256 geometry cache entries, and five-draw-call maximum remain in place.
- Diagnostics now separate source-query time, cumulative CPU work, longest
  preparation batch, elapsed readiness, cache hits, and completed updates.

### Second-pass validation

`npm run test:map`: three passing tests in desktop Edge, including height parity,
material parity across all themes, initial enhancements without camera interaction,
all six theme/time combinations without geometry rebuilds, zoom/pitch/rotation,
cache reuse, repeated idle repaints, a 600 px viewport, controls, and layer removal.
There were no browser errors. Day/Night overview and crown close-up screenshots
were visually inspected; screenshots wait for paint transitions to finish.

In the measured run, source queries took 1.1–4 ms across the recorded preparations.
The first 38 crowns were ready in 991 ms, with three draw calls and 1,928 triangles.
Subsequent recorded camera preparations took 78–275 ms; returning to the starting
view reused all 38 crowns. Individual batches reached 10.5 ms during initial work,
so the 3 ms budget is a cooperative target, not a hard real-time guarantee. A single
triangulation, source query, or final merge cannot be interrupted mid-operation.
These timings measure enhancement preparation, not FPS or network tile latency.
The 600 px check is viewport coverage, not a test on physical mobile hardware.

The production build retains the existing large-bundle warning. This pass adds no
dependencies and does not change tree assets or rendering.
