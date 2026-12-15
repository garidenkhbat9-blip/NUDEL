# City-wide building styling

Historical building-stability baseline. The later [world visual redesign](world-visual-redesign.md) replaces the gray palettes with coordinated environment/material families and reduces the custom material batches; the geometry, coverage and fallback work below is retained.

This supersedes the candidate limits described in the earlier building refinement/LOD notes. The stable native building body remains the authority for every footprint.

## Causes fixed

- Ordinary windows previously shared a bounded nearest-building selection with optional architecture. Height/size, compactness, polygon complexity, tile-boundary and distance filters excluded otherwise visible buildings, including large towers.
- Low buildings were excluded from facade preparation and retained only the body material. Native caps also faded to zero at far zoom.
- A ground-position/radius selection misses elevated roofs whose footprint center is outside a close camera view. Discovery now queries the projected native building volumes, with a 96-pixel screen margin.
- MapLibre's rendered geometry subdivides straight walls. Resetting facade coordinates at every subdivision increased triangles and interrupted window rows. Collinear points are collapsed within 1 cm; real corners and courtyard rings remain. Window coordinates and occupancy now continue along each perimeter, including narrow facets of round towers.

## Architecture

1. **All buildings:** opaque MapLibre `runub-building-base`, with deterministic ID-based facade variation and height/use palettes. No custom renderer can shorten, hide or replace this base.
2. **All buildings:** native `runub-building-roof` cap at height to height + 0.18 m, using tier/ID-based roof colors. It retains 35% opacity at far zoom and smoothly reaches full opacity at zoom 15.7. This and the native facade tint remain when custom geometry is unavailable or fails.
3. **Visible buildings:** one merged facade pass. Each real wall uses two triangles; a shared shader draws windows, roof edges and bands. No per-window geometry, texture downloads or additional dependencies.
4. **Optional crowns:** selected safe convex rooftops only, capped at 32 desktop / 16 narrow viewport. These are the only details retaining a radius/selection budget. Other buildings still receive their cap, facade treatment and applicable windows.

| Tier (wall height) | Treatment |
| --- | --- |
| Low, under 12 m | Varied light facade/roof, restrained horizontal trim and sparse fake windows |
| Mid, 12–45 m | Regular window rows, roof edge/cap, facade tint variation |
| High, 45 m or more | Denser rows, corner strips on suitable walls, stronger nighttime occupancy, roof top accent; optional lightweight crown |

IDs seed facade/roof shades, window occupancy and crown proportions. Missing IDs use a deterministic property fallback. MultiPolygons, courtyards, large/narrow buildings and clipped features are eligible for facades. Unsupported or invalid custom geometry retains the native tint and roof cap.

Optional crown construction is isolated from facade preparation. A crown exception or invalid crown mesh keeps the cached facade, disposes partial crown geometry, and records the failed attempt so camera changes do not repeatedly rebuild it. A malformed footprint cannot abort discovery for other buildings. Coverage diagnostics report actually prepared facades and crowns, with separate native-fallback and crown-fallback counts.

Windows use metre-based spacing (low 4.2 × 3.4 m, mid 3.4 × 3.2 m, high 2.8 × 3.1 m). Zoom changes opacity/density, never window dimensions. Roof details fade over 14.2–15.7, windows over 14.5–16.2 and density over 15.5–17.3, with no upper cutoff. New geometry fades in over 320 ms; the previous batch stays until its replacement is ready. Native caps remain throughout.

Facade walls offset outward by 0.12 m and use polygon offset; crowns begin 0.20 m above the roof. Merged bounds are recomputed and custom mesh frustum culling is disabled. Normal day stays cool and light; Normal night uses restrained warm/cool windows. Neon adds stronger cyan roof/corner accents, particularly at night. Existing trees, controls, map source and real footprints are preserved.

## Performance and verification

Discovery runs after camera/source changes settle, not every animation frame. Geometry preparation yields in approximately 3 ms batches, uses caches, and merges facades into one draw call; crowns share at most five more. Straight-wall simplification avoids carrying projection subdivisions into the GPU geometry.

Validation covers expression/JS parity, missing/string IDs, all three tiers, elevated bases, courtyard offsets, real footprint corners, continuous tower window coordinates, smooth LOD at zoom 14–20, projected close-up roofs, all four palettes, native fallback, controls, trees, cache reuse and idle stability. Screenshots are written into `test-results/` by `npm run test:map`.

Observed verification on 2026-10-26:

- Production build passed after the fallback hardening. Existing Vite large-chunk warning remains; main bundle is 1,961.57 kB / 539.27 kB gzip. No dependency was added for this change.
- Downtown coverage: all 244 queried source features received facade geometry, with 0 missing and 0 geometry fallbacks. Tier counts were 95 low, 105 mid and 44 high. Features can contain multiple footprints; these are not counts of individual buildings.
- That view used 4 custom draw calls, 23 optional crowns and 60,454 triangles. Other tested views used 4 draw calls and approximately 6,282–157,852 triangles, depending on the number of footprints in the returned MultiPolygons. The native base and roof pass are separate from these custom counts.
- The latest local headless Edge orbit measured median frame intervals of 66.7 ms with custom details hidden and 66.6 ms with details visible (p95 100.2 / 150 ms). This environment is slow even for the base map. These short samples are observations, not a smooth-FPS or physical-mobile guarantee. The densest tested preparation took 5.6 seconds, including a 225 ms maximum batch; the 3 ms cooperative budget cannot interrupt one large feature. Cached downtown revisits took 1.6 seconds, and native styling stayed visible during preparation.
- Six geometry/palette tests and the camera/theme/control/fallback integration test passed together, with no browser errors. Screenshots are in `test-results/styling-final/`; desktop day/night, close-up low-rise trim and tower windows, and the narrow viewport were inspected. A separate fault-injection regression exercises optional crown exceptions while requiring complete visible facade coverage.
- The fade regression and all 26 live day/night zoom samples passed from zoom 14 through 20 and back. The target building retained its facade/crown even with its ground center off-screen at zoom 20 in both themes; no browser errors occurred. Evidence is in `test-results/styling-fallback-lod/`.
- The injected crown-failure test passed: all 23 selected crowns failed deliberately, while all 244 facade features remained, with zero missing facades and one custom draw call. Native roof caps remained queryable. All 10 tests passed across the two focused runs.

## Changed files

- `src/buildings/building-style.ts`: tier classification, deterministic seeds and native facade/roof palettes.
- `src/buildings/building-architecture.ts`: all-visible facade discovery, unrestricted footprint support, bounded crowns and coverage diagnostics.
- `src/buildings/building-facades.ts`: three-tier shared shader, continuous perimeter windows and low-rise bands.
- `src/buildings/building-geometry.ts`: footprint-preserving straight-wall simplification.
- `src/buildings/building-lod.ts`: persistent native cap opacity and shared fades.
- `src/main.ts`: native roof availability from the base layer's minimum zoom.
- `tests/building-style.spec.ts`, `tests/building-lod.spec.ts`, `tests/map.spec.ts`: regression, coverage, screenshots and local frame cadence checks.
- `playwright.config.ts`: disables continuous WebGL screenshot tracing for the rendering/performance tests; explicit visual screenshots remain enabled.

The base source currently supplies the 3D layer from zoom 13. The 3D toggle intentionally controls its visibility; decorative LOD never hides it.
