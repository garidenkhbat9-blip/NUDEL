# RunUB world visual redesign

Normal Day's palette and material mix were subsequently refined in [the focused daytime pass](day-palette-refinement.md). The original implementation record below is retained; Night and Neon styling remain as documented here.

## Preservation and audit

Before edits, the complete existing `src`, `scripts`, `docs`, `tests`, style JSONs, package files, configuration and Git diff/status were copied to `.restore/world-visual-20261026-163137/`. Existing uncommitted work was retained. SHA-256 checks confirm both real OSM-derived tree/forest GeoJSON files are unchanged.

Installed versions audited: MapLibre GL JS 6.15.0, maplibre-landmarks 0.6.0, Three.js 0.186.1, Vite 8.3.5; Node 24.7.0. The map still uses the `openmaptiles` vector source at `https://tiles.openfreemap.org/planet`, its existing fonts/sprites, and no paid provider.

The washed-out appearance came from three independent palettes and broad overrides:

- The old generator matched all landuse/landcover as park, even sand, ice, schools and urban parcels. Its residential branch could never run after that match.
- Runtime code then replaced most landuse/landcover with `#e1e8e2`, used one pale green for the remaining vegetation, and retained only 30% grass / 40% wood opacity.
- Every road surface used the same white day color. Paths were further reduced to 22% opacity. Paved-area sprite patterns were not controlled by the palette.
- Building facade families were all neighboring blue-gray shades. Roof, window, light-rig and tree colors were defined independently.

Live source inspection was recorded in `test-results/world-before/.../world-observations.json`. Urban parks/gardens are predominantly `landcover` features with `class=grass` and subclasses `park`, `garden`, `flowerbed`, `village_green`, `recreation_ground`, `grassland`, `meadow` or `scrub`. `wood` includes `wood` and `forest`. `park` also contains the Bogd Khan protected-area boundary, which is not evidence that all enclosed terrain is forest. Transportation exposes `class`, optional `subclass` and optional `surface=paved/unpaved`. These match the [OpenMapTiles transportation schema](https://github.com/openmaptiles/openmaptiles/blob/master/layers/transportation/transportation.yaml).

## One environment source of truth

- `src/environment-theme.ts`: typed terrain, vegetation, water, road, architecture, glass, windows, lighting, atmosphere, labels, H3 and UI accent tokens. Four complete environments; stable family ordering across them. Ulaanbaatar Auto phase calculation lives here.
- `src/environment-style.ts`: semantic source/class/subclass rules shared by generation and runtime. Keeps original feature filters, geometry, road widths and ordering. Adds only one layer for existing urban landuse classes omitted by Liberty, below detailed vegetation, roads, water and buildings. Protected-area fills remain faint.
- `src/environment-lighting.ts`: supported MapLibre light/sky APIs and maplibre-landmarks' exported mutable `THEMES` registry plus public `setTheme`. One shared sun/hemisphere rig per existing scene; no shadows or new atmospheric meshes. Existing tree season/snow/wind behavior stays intact.
- `scripts/style-base.json`: pinned pre-redesign Liberty topology. `npm run styles:build` uses the shared TypeScript rules, validates both outputs, and generates `public/styles/day.json` and `night.json` offline. Explicit `--refresh-base` can fetch upstream topology. Requires Node 22.18+ or 24 for erasable TypeScript, consistent with this Vite toolchain.

`main.ts` applies these tokens in place, without `setStyle` on mode changes or downloading tiles again. One existing `style.load` listener restores custom layers and the selected environment after external style replacement. Tree setup is now idempotent. UI layout/navigation is preserved; its accent color follows the environment.

A separate `styledataloading` cleanup disposes only custom layers already detached by a full style replacement. MapLibre does not call their `onRemove` at that point; waiting until `style.load` allowed obsolete tree listeners to query removed sources during the new terrain event. The cleanup prevents those warnings and releases the old shared renderer references. Live layers survive normal theme changes.

## Art direction

Normal Day uses warm pale land, distinguishable fresh greens, deeper natural woodland, clean blue water, muted asphalt and warm pedestrian stone. Earth color requires an explicit unpaved surface; unknown paths stay neutral warm paving. Schools, pitches, playgrounds, airports and paved plazas are not assigned grass merely because they are landuse.

Normal Night uses readable blue-slate ground and roads, dark green landscape, blue rivers, family-tinted roofs and selective amber/cool windows. It retains architectural identity rather than turning every building the same blue. Neon retains these landscape/material families; it adds cyan/violet roof and corner accents, cooler glass, and selectively brighter major routes. Normal + Auto remains the fresh-session default. Saved user choices remain respected.

Six building families: ivory, terracotta, modern blue, sage, lavender and sandstone. Low-rise mixes emphasize warm families; mid-rise blocks use a broader balanced mix; towers emphasize blue/sage with restrained lavender. Stable IDs, height tier and available classification select the family; missing IDs use the existing deterministic property fallback. Native facade and cap expressions use the same family index as custom crowns. Subtle shade variation stays deterministic across zoom/theme/reload.

The existing low/mid/high facade geometry, real footprints, roof forms, window dimensions, courtyard normals, smooth LOD and native full-height fallback are preserved. Occupied-room fractions are controlled centrally (42% ordinary, 53% towers). Optional crown failures still retain all facades and native caps.

## Performance

Six roof families use a uniform palette indexed by one vertex attribute, sharing one crown material and one trim material. Together with the facade overlay, this reduces the downtown custom pass from 4 draw calls to 3 while retaining exactly 60,454 triangles / 29,637 facade walls / 244 source features. The crown count remains 23. Palette changes update uniforms/paint properties; they do not rebuild geometry or allocate per-building materials. The same cached sources and tree objects remain in use.

The fixed-camera headless baseline recorded orbit medians of 184.1 / 216.6 ms; after recorded 50.0 / 49.9 ms. Host load varied substantially (an earlier baseline was 83.3 / 100.2 ms). These observations are not a causal speedup claim or a device FPS guarantee. The reliable optimization is fewer draw calls with unchanged geometry, and the integration test checks that theme switches do not increment geometry preparation counts.

## Visual evidence

Open [the interactive before/after comparison](../test-results/world-review.html). Actual captures are under `test-results/world-before/` and `test-results/world-after/`. Normal Day/Night were captured at all four fixed cameras; Neon Day/Night at the central camera.

| Location | Longitude / latitude | Zoom | Pitch | Bearing |
| --- | --- | --- | --- | --- |
| Sukhbaatar Square | 106.9176 / 47.9189 | 16 | 58 | -15 |
| Mixed district | 106.8975 / 47.9175 | 16 | 58 | -15 |
| National Garden Park | 106.945 / 47.899 | 15.8 | 50 | -15 |
| Tuul River / riparian forest | 106.925 / 47.884 | 15.3 | 45 | -15 |

Inspected screenshots show distinct green parks/gardens, deeper woodland, mapped blue ponds/river, separate paving/asphalt, differentiated architecture and intact autumn trees. Current-season trees are intentionally not forced to summer green.

## Final validation (2026-10-26)

- `npm run styles:build`: both generated styles pass the installed MapLibre style validator. Generation uses no network unless explicitly refreshing the base.
- `npm run build`: TypeScript and Vite passed after final lifecycle cleanup. Main output 1,967.92 kB / 541.60 kB gzip. Existing large-chunk warning remains; no dependency was added.
- All 16 distinct tests passed across the focused runs: 6 building geometry/material tests, 2 LOD tests, 2 building integration/failure tests, 4 environment/schema/time tests, 1 world interaction/restoration test and 1 fixed-camera screenshot/performance test.
- Day/night LOD sweep: 26 samples through zoom 14–20 and back, including elevated facades with off-screen ground centers. No browser errors or vanished target details.
- Four environment combinations at zooms 14, 15, 16 and 17: native bodies/caps present; source and tree references stable; no geometry preparation triggered by theme switching; custom draw calls at most 3.
- Auto changed correctly between local noon and 22:00; manual Day overrode Auto. Fresh controls remained Normal + Auto. Style replacement with Night JSON while Day was selected restored Day, kept camera position and restored both tree layers without missing-source warnings.
- A real browser click captured an H3 cell (owned count 4 to 5, captured 0 to 1) and moved the runner. Counts persisted through style replacement. Existing map tests also exercised 3D/hex toggles, Center, narrow viewport and native fallback.
- Forced crown exceptions kept complete facade coverage; removing enhancements retained native bodies. Tree/forest GeoJSON hashes match the pre-edit backup. `git diff --check` passed.
- Initial test harness failures were corrected: MapLibre now returns a typed Color for the native expression, `createExpression` requires a root key, and `getStyle()` deliberately omits custom layers. The final restoration check uses `getLayer()` for custom trees. Those fixes do not relax the rendering or coverage assertions.

Final integration evidence is in `test-results/world-integration-final/`; building regression evidence is in `test-results/world-regression/`. The world screenshot/performance observation run is in `test-results/world-after/`.

## Files changed in this environment pass

- New: `src/environment-theme.ts`, `src/environment-style.ts`, `src/environment-lighting.ts`, `scripts/style-base.json`.
- Updated integration: `src/main.ts`, `src/runub-trees.ts`, `src/style.css` (accent colors only).
- Updated materials: `src/buildings/building-style.ts`, `building-facades.ts`, `building-architecture.ts`. Existing geometry simplification and LOD modules were retained unchanged.
- Generator/output: `scripts/generate-styles.mjs`, `public/styles/day.json`, `public/styles/night.json`, `package.json` (`styles:build`).
- Tests: new `tests/environment.spec.ts`, `environment-integration.spec.ts`, `world-visual.spec.ts`; updated typed-color assertion in `tests/building-style.spec.ts`.
- Documentation: this report and the supersession note in `docs/building-city-styling.md`. Actual screenshot comparison: `test-results/world-review.html`.

The pre-existing dirty package lock, Playwright configuration and other earlier building work were preserved.

## Limits

- Auto preserves the project's existing 07:00–19:00 Ulaanbaatar day boundary. The application had no interpolated dawn/dusk system to preserve; the library's seasonal tree behavior remains enabled.
- Vector data can merge multiple footprints into one feature. Such footprints share their feature's material identity, and features missing IDs share the deterministic property fallback. No geographic district/landmark identity is invented.
- Physical GPS tracking was not present in this project. The existing marker movement and H3 click-to-capture interaction are the navigation behavior being verified.
- No animated water, bloom, real-time shadows or invented terrain/vegetation was added. Distant details still simplify, while native tinted bodies/caps remain. The existing vector source's 3D range starts at zoom 13.
- maplibre-landmarks exposes palette configuration through a shared registry; this app has one map. A future multi-map app with independently themed maps would need to isolate that registry.
- The existing large-bundle build warning remains. Physical mobile GPU performance is not established by headless browser measurements.
