# RunUB visual stability — 2026-10-27

This supersedes the Normal Day palette in `day-visual-coherence.md` and completes the interrupted building-polish work. Existing source, tests, styles and tree datasets were preserved in `.restore/visual-stability-20261027/` before the relevant changes.

## Rendering causes and fixes

- **Zoom-dependent roof blending:** the native roof cap interpolated from 35% to 100% opacity. Its roof color mixed with the building underneath and changed across zoom. It is now fully opaque at every building zoom, with the existing raised 18 cm cap and fixed height. The main building body remains the single full-height MapLibre base extrusion; the old basemap extrusion remains hidden.
- **Ground overlays above architecture:** H3 fills/outlines were appended after 3D layers. They are now inserted below buildings so territory color does not repaint architecture. Capture and runner behavior remain active.
- **Merged crown transparency:** crown/trim meshes did not write depth, allowing overlapping faces to blend without per-building face sorting. They now write depth while retaining their lightweight fades. Window overlays still use their existing 12 cm outward wall-normal offset and polygon offset, with depth testing; they do not replace or tint the full building mass.
- **Thin-line flicker:** roof and corner accents were sampled as narrow unfiltered strips. Their coverage is now integrated over the pixel footprint, like the existing filtered windows. Windows retain fixed meter-based dimensions and stable occupancy.
- **Early crown disappearance:** the rendered-feature query could stop returning a crown before its distance fade finished. The bounded previous crown selection is retained through the complete 1,100–1,400 m fade, including footprint extent. A live pan test failed before this fix and passes afterward.
- **Preparation/arrival churn:** previously seen details restarted their arrival fade after leaving the selection. A bounded age cache preserves their age on return. An asynchronously prepared batch is discarded if the camera has changed before commit; a regression deliberately holds a pending batch and moves the camera. Late tile events request a rendered frame so queued discovery cannot remain waiting on an idle map.

The geometry cache, one merged facade pass, bounded 32/16 crown selection and three custom draw calls are retained. No new per-window meshes or postprocessing passes were added.

## Zoom behavior

| Detail | Fade start | Full detail |
| --- | ---: | ---: |
| Custom roof accents | 13.8 | 16.2 |
| Windows | 14.0 | 16.8 |
| Fine facade density | 14.8 | 17.3 |

These are continuous smoothstep fades. There is no upper-zoom cutoff. Native bodies and roof colors do not fade with detail LOD. Newly discovered details use a 450 ms arrival fade; cached returns do not restart it.

## Normal Day palette

| Surface | Color |
| --- | --- |
| Ground / urban / alternate ground | `#DFE4E8` / `#D9DFE4` / `#D7DEE4` |
| Main / secondary / residential streets | `#98A5B1` / `#ABB5C0` / `#B6BEC8` |
| Walkways / sidewalk / casing | `#CDD4DC` / `#C8CFD6` / `#C8CED5` |
| Parks / grass | `#A9CFA1` / `#B1D3A6` |
| River / deeper water / pond | `#8EC5E8` / `#73ADD2` / `#A2D1EA` |
| Silver / glass blue / stone buildings | `#BFC8D2` / `#90A9BE` / `#C0BAB1` |
| Teal / lavender-gray / slate accents | `#8EAFA8` / `#B1AEC0` / `#8E9FAF` |

With approximately 20% high-rise features, the weighted mix is 50% silver, 25% glass blue, 15% stone and 10% accents. Towers favor blue/slate. Assignment uses the existing deterministic feature seed and height tier, never zoom. Native body/roof expressions and custom crowns read the same theme families. The percentages are per vector feature, not a viewport quota; a MultiPolygon feature can contain several footprints.

Night and Neon palette values/assignments are unchanged. The generated Night JSON is byte-identical to the saved pre-change copy; shared rendering fixes apply in every mode.

## Botanical Garden

See [editable tree-zone instructions](tree-density-zones.md). The local OSM garden boundary is configured at `density_multiplier: 0.35`. The rebuild retained 138 of 356 local candidates. Of 975 original urban features, 955 remain unchanged and 20 intersect the override. All 2,557 forest features and the complete forest file are unchanged. Comparing the regenerated data against the saved baseline with only the override function applied produces identical results.

## Files changed in this pass

- `src/environment-theme.ts`, `public/styles/day.json`: requested daytime palette and controlled family weights.
- `src/main.ts`: territory layer order and development-only coordinate collector.
- `src/buildings/building-lod.ts`: constant opaque native roofs and broader detail fades.
- `src/buildings/building-architecture.ts`: crown depth, fade retention, arrival ages, stale-camera rejection and update diagnostics.
- `src/buildings/building-facades.ts`: pixel-filtered roof/corner accents.
- `scripts/build-runub-trees.py`, `public/data/runub-trees.geojson`: editable projected density zones and garden-only output changes.
- `tests/building-lod.spec.ts`, `tests/map.spec.ts`, `tests/environment.spec.ts`, `tests/environment-integration.spec.ts`, `tests/world-visual.spec.ts`: updated regression coverage and garden camera.
- `tests/visual-stability.spec.ts`, `tests/test_tree_zones.py`: camera race, street contrast, coordinate logger and tree-zone tests.
- This report, `docs/tree-density-zones.md`, and the supersession note in `docs/day-visual-coherence.md`.

## Verification

The production TypeScript/Vite build passes. Five Python tests pass, covering projected polygons, exclusion precedence, deterministic/monotonic probabilistic thinning, untouched outside geometry and mapped nodes. The full OSM rebuild validates zero output geometries outside the region and zero overlaps with existing exclusions.

Final browser verification and matched screenshots are recorded under `test-results/visual-stability-approved/`. The earlier targeted run passed all 16 checks, and the subsequent integration run passed all seven checks, including the deliberately delayed-camera-batch regression.

The existing large JavaScript bundle warning remains. Short headless Edge timing samples are useful regression observations, not a guarantee of smooth frame rates on every physical device.
