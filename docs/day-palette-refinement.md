# Normal Day palette refinement — 2026-10-26

The daytime mix below was subsequently simplified in [the visual coherence pass](day-visual-coherence.md). This earlier record is retained for comparison.

This focused pass supersedes only the Normal Day palette and family distribution described in `world-visual-redesign.md`. Existing uncommitted work was preserved in `.restore/day-refinement-20261026/` before editing.

## Cause and scope

The previous low-rise mix favored ivory, sandstone and terracotta. Sandy ground, cream road casings, warm sunlight and yellow-green ambient fill reinforced the warm cast. Normal Day now uses cooler surfaces and neutral daylight. Night and both Neon modes keep their previous palettes, lighting and family assignments. Native extrusions, footprints, window dimensions/occupancy, roof forms, LOD, seasonal trees and interaction architecture remain intact.

## Normal Day tokens

| Surface | New colors |
| --- | --- |
| Base / urban / alternate ground | `#E9ECE7` / `#E2E6E2` / `#DCE3DE` |
| Grass / park / garden / forest | `#A8D5A2` / `#92C98A` / `#7FBE88` / `#5E9A6D` |
| Woodland / meadow / scrub / wetland | `#6CA77B` / `#ACCBA0` / `#93B78E` / `#8ABBA7` |
| River / deep water / pond / shoreline | `#6CBEE8` / `#4EA5D1` / `#8ED2EE` / `#BCE4ED` |
| Major / secondary / residential roads | `#B8C1C7` / `#C7CDD0` / `#D5D8D6` |
| Pedestrian / sidewalk / casing / markings | `#DDD8CB` / `#DDE0DA` / `#EFF1ED` / `#F5F6F1` |
| Glass / architectural edge | `#7DA7BC` / `#D8E1E4` |
| Sun / sky fill / ground fill | `#F4F7FF` / `#E6EDF1` / `#B6C3BB` |

Mapped soil and sand retain their natural earth tones. Labels, haze and shadow tint were cooled to match. No map classifications, source data or layer ordering changed.

| Building family | Target share | Facade | Roof | Trim |
| --- | ---: | --- | --- | --- |
| Light concrete | 40% | `#D9DEE2` | `#B7BEC6` | `#BFC7CD` |
| Cool glass | 20% | `#AFC5D2` | `#7D99AA` | `#8EA8B8` |
| Sage | 15% | `#B7C8BB` | `#7F9A8D` | `#94A99A` |
| Sandstone | 10% | `#D9C9B2` | `#AA9B8B` | `#C2B198` |
| Lavender | 10% | `#B8AFD6` | `#7E77A5` | `#938AB8` |
| Brick accent | 5% | `#C98268` | `#915D4F` | `#A86552` |

Twenty weighted slots live in the central theme module. A deterministic two-round integer hash selects a slot from the existing ID/property seed. Native MapLibre expressions and Three.js crowns calculate the same index. Small existing shade variations remain. The original tier-based indices are retained for Night and Neon; paired crown indices allow a uniform-only mode switch without geometry regeneration. Directional lighting still creates facade-side shading.

The distribution test exposed bias in an initial one-round hash for regularly spaced IDs; the final two-round version stays within one percentage point of every requested share over 10,000 IDs at strides 1, 2 and 10, across all three height tiers. These are statistical feature-level targets, not a quota per viewport. Vector features can merge multiple footprints; merged footprints and missing-ID property fallbacks can share a family.

## Verification

- `npm run styles:build` and `npm run build` passed. Existing large-bundle warning remains (main bundle 1,969.82 kB / 542.21 kB gzip).
- All 13 final Playwright checks passed in `test-results/day-refinement-final/`: geometry/material parity, distribution, style validation, semantic terrain classes, Auto time, and actual browser integration/screenshots.
- Browser testing covered all four themes at zooms 14–17, stable source/tree references, no geometry updates on theme switches, native bodies/caps, H3 capture, runner movement and restoring the selected Day mode after loading Night JSON. No browser errors were recorded.
- Matched before/after captures cover Sukhbaatar Square, a mixed district, National Garden Park and the Tuul River. Inspected images show cooler architecture and ground, distinct green landscape and blue water, intact windows/roofs, and the preserved Night appearance. Autumn foliage remains seasonal.
- Regenerated `night.json` is byte-identical to the pre-pass copy: SHA-256 `85741B34C957F6ED1EF263D58E25598F0640FF566E5263E7CB89B10E09F8FB66`.
- Central geometry is unchanged: 244 source features, 23 crowns, 29,637 facade walls, 60,454 triangles, 3 custom draw calls. Only one additional float per crown/trim vertex stores the Normal Day index; no new materials or draw calls.
- Two orbit samples had median frame intervals of 49.6 / 33.4 ms before and 49.6 / 33.3 ms after on this test host. This is a limited headless comparison, not a mobile FPS guarantee.

[Open the matched screenshot comparison](../test-results/day-refinement-review.html).

## Files modified in this pass

- `src/environment-theme.ts` — isolated Normal Day tokens and weighted material slots; original Neon Day palette preserved.
- `src/buildings/building-style.ts` — matching deterministic native/custom weighted selection.
- `src/buildings/building-architecture.ts` — cached paired crown indices and theme uniform.
- `public/styles/day.json` — regenerated from the existing source of truth. Night JSON was regenerated without a content change.
- `tests/environment.spec.ts` — family parity, distribution and legacy-assignment checks.
- `tests/environment-integration.spec.ts` — restore check reads the theme token instead of the superseded hardcoded day color.
- This report and a reference in `docs/world-visual-redesign.md`; local screenshots/comparison under ignored `test-results/`.

No dependencies, geographic data, main application controls, window geometry, tree geometry or H3 logic were changed.
