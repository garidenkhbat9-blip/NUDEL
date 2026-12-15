# Normal Day visual coherence

Historical palette record. The current palette and rendering behavior are documented in [visual stability](visual-stability.md).

This pass replaces the previous six-color daytime mix with a restrained concrete/glass palette. It applies only to Normal Day. Existing work was copied to `.restore/day-coherence-20261026/` before editing.

## What changed

The earlier palette reserved 40% of source features for sage, sandstone, lavender or brick; some vector features contain many footprints, making those accents dominate entire patches. Normal Day now targets **75% neutral concrete, 20% muted blue-gray glass and 5% subtle sage**. No purple, brick or sandstone material is selected in this mode. Three named material constants keep tuning localized; legacy family keys remain compatible with the existing renderer and unchanged Night/Neon identities.

| Material | Facade | Roof | Trim |
| --- | --- | --- | --- |
| Concrete | `#DDE3E8` | `#BBC6CF` | `#C2CDD5` |
| Muted glass | `#BCCBD5` | `#A8B9C6` | `#B2C2CE` |
| Subtle sage | `#C4D0CC` | `#ABBDB7` | `#B9C9C3` |

The existing deterministic two-round seed selection is retained. Native facades/caps and custom crowns share the weighted slots. No zoom-dependent palette branches, per-frame randomness, new materials, shader changes or geometry rebuilding were introduced. Percentages are statistical targets per vector feature, not exact quotas in each viewport.

| Environment surface | Normal Day colors |
| --- | --- |
| Base / urban / alternate land | `#EEF2F5` / `#E7EDF1` / `#E4EBEF` |
| Major / secondary / residential roads | `#95A4B0` / `#ACB9C3` / `#C1CCD4` |
| Pedestrian paving / sidewalks | `#DCE2E5` / `#E2E8EB` |
| Grass / park / garden / forest | `#A2D09C` / `#87BE83` / `#76B580` / `#568F66` |
| River / pond / deeper water | `#75C4E8` / `#91D4EE` / `#59ACD4` |

Roads are darker than the receding land, with a consistent cool hierarchy; existing road geometry and widths are preserved. Building outlines now use a separate cool architectural token instead of soil. Playgrounds and pitches use a neutral recreation token instead of sand, without assuming they are grass. Actual mapped sand/earth and explicitly unpaved trails retain their natural materials. Label halos and haze now match the cooler land. H3 territory tints, including amber enemy territories, remain functional and unchanged.

## Verification

- `npm run styles:build` and `npm run build` passed. The existing bundle-size warning remains.
- All **13 Playwright tests passed** in `test-results/day-coherence-after/`.
- Actual Edge browser captures cover Normal Day/Night at Sukhbaatar Square, a mixed district, National Garden Park and Tuul River; Neon Day/Night at the central camera. Inspected captures show coherent buildings, darker recognizable roads, fresh green parks and clean blue water.
- All four modes were exercised at zooms 14–17. Window/roof detail, native bodies/caps, stable source/tree references and no geometry updates during theme changes were verified. Auto time, manual override, style reload, H3 capture and runner movement passed. No browser errors were recorded.
- Normal Night was compared visually at the same camera before/after. Its generated JSON is byte-identical: SHA-256 `85741B34C957F6ED1EF263D58E25598F0640FF566E5263E7CB89B10E09F8FB66`. Night and Neon token values/assignments are unchanged.
- Central custom geometry remains 244 source features, 23 crowns, 29,637 facade walls, 60,454 triangles and 3 draw calls. No new render work was added. Hardware/mobile FPS is not established by headless testing.

[Open the matched before/after browser comparison](../test-results/day-coherence-review.html).

## Files changed

- `src/environment-theme.ts`: Normal Day materials, weighted slots, terrain/roads/vegetation/water tokens, separate recreation and architectural outline tokens.
- `src/environment-style.ts`: consume the new optional tokens, preserving other themes through existing-color fallbacks.
- `src/main.ts`: use the architectural outline token at initialization and theme switching.
- `public/styles/day.json`: regenerated from shared source tokens. Regenerated Night JSON has no content change.
- `tests/environment.spec.ts`: updated target distribution and recreation semantics; existing family/zoom parity checks retained.
- This report and a supersession reference in `docs/day-palette-refinement.md`; screenshot comparison and captures under ignored `test-results/`.

`src/buildings/building-style.ts` was inspected and reused unchanged. No changes were needed to the stable seed algorithm, windows, crowns, LOD, tree data or interaction systems.
