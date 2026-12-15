# Building detail LOD stabilization

Historical LOD notes. See [city-wide styling](building-city-styling.md) for the current all-visible facade selection, tier system and persistent roof caps.

The native building body is unchanged: full height, opacity 1, independent of all
decorative layers. Existing controls, native roof caps and trees are retained.

## Causes

- Oversized far windows: the old shader interpolated floor spacing from 6.4 m to
  3.2 m with zoom and removed column separation at medium/far LOD. That turned
  individual windows into wide, double-floor bands. Occupancy IDs also changed
  as the grid moved, so lighting shuffled during zoom.
- Popping: native roof caps, custom layer rendering and detail discovery all had
  a hard zoom-15 cutoff. The window shader discarded coverage below 0.35 instead
  of blending it, and swapping batches introduced new decorations fully visible.
- Close disappearance: the selector projected only each building's ground-level
  center and rejected it outside a 64 px screen margin. At high zoom/pitch that
  point can leave the viewport while the elevated roof and walls remain visible.
  Source-tile churn could also remove a previously selected building. The new
  regression sweep reproduces an offscreen ground center at zoom 20 while its
  roof and windows remain visible in both day and night screenshots.
- Three.js frustum culling was enabled on merged detail batches. It is disabled
  as a defensive measure, with bounds recomputed after transforms/merging. The
  confirmed close-up cause is the ground-center selector; a separate frustum
  failure was not independently reproduced. MapLibre's camera/near plane is kept
  unchanged so detail depth and tree/native-building occlusion stay consistent.

## Current behavior

| Detail | Smooth zoom transition | Close zoom |
| --- | --- | --- |
| Roof tint, crowns and roof edges | 14.2–15.7 | Full weight, no upper cutoff |
| Window visibility | 14.5–16.2 | Full weight, no upper cutoff |
| Window contrast/density | 15.5–17.3 | Full fixed grid |

Discovery/render infrastructure starts at 13.5 while both fades are still zero.
The pane grid is always 3.4 m horizontally by 3.2 m vertically, clipped to the
actual wall dimensions/base/height. Pane dimensions, floor positions and occupancy
do not depend on zoom. Zoom only adjusts alpha/contrast. Subpixel windows become
subtler using screen-space derivatives instead of being enlarged into bands.

Facade overlays use one transparent pass with depth testing, no depth writes and
no individual window meshes. The native body underneath stays fully opaque.
Wall planes sit 12 cm outside the real wall normal, with a small polygon offset.
Roof caps keep their 18 cm offset; custom crowns start 20 cm above the body roof.
Native cap opacity and custom roof fade use the same smoothstep endpoints.

Selection is now world-distance based, not screen-center based. It retains active
nearby footprints through tile churn, uses 120 m selection hysteresis, and keeps
existing crown choices where possible. Distance opacity tapers between 1.1 and
1.4 km. The 128/64 desktop/narrow-view facade limits, 32/16 crown limits, six
maximum custom draw calls, 256-entry geometry cache and cooperative batches remain.
Newly introduced buildings fade over 320 ms after compilation; existing details
keep their fade age. Only that short arrival fade requests additional frames.
Theme changes still update uniforms/paint without rebuilding geometry.

## Validation and artifacts

`npm run build` passes. `npm run test:map` passes all six tests with zero browser
errors (5.4 minutes for the final full suite). Tests include
monotonic/continuous fade weights through zoom 24, native/custom roof fade parity,
height parity, wall offsets, theme/controls/tree preservation, cache reuse, and
base survival after both decorative layers are removed or startup fails.

The dedicated browser sweep visits 14, 14.8, 14.99, 15.01, 15.6, 16.4, 17.5,
18.5, 19.5 and 20, then returns through earlier levels in both Normal Day and
Normal Night (26 settled camera samples). It verifies the same target retains
its facade and crown, including when its ground center leaves the screen.

Screenshots under
`test-results/building-lod-details-survi-91632-th-offscreen-ground-centers/`
were visually inspected at far (14), transition (14.99/15.01), medium (16.4),
close (18.5) and extreme close (20) zoom in both day and night. Roofs/windows
remain visible at close zoom, and far windows no longer turn into broad bands.
The `lod-sweep` test attachment records the target, each sample's fade weights,
selection/culling state and browser errors. Screenshots/traces are untracked.

The regression target retained its crown and facade in all 26 samples, including
two zoom-20 samples whose ground centers were outside the old selection margin.
The general map test recorded four custom draw calls and 2,922–3,438 triangles
across its sampled preparations. The 3 ms batch budget is cooperative, not a hard
bound; the final run included a 36.3 ms batch. These are preparation/geometry
measurements, not a frame-rate benchmark.

Initial browser runs exceeded tile-load/test deadlines; the far sweep now uses
35-degree pitch and allows for external tile latency. Mobile hardware FPS and
all possible camera/inside-building positions have not been benchmarked. The
existing Vite large-bundle warning remains; no dependencies were added.

## Files changed

- `src/buildings/building-lod.ts`: shared thresholds and native/custom fade weights.
- `src/buildings/building-facades.ts`: fixed-size grid, continuous alpha, wall offset.
- `src/buildings/building-architecture.ts`: stable selection, arrival fades, bounds,
  culling protection, roof clearance and diagnostics.
- `src/main.ts`: native roof fade and selection diagnostics; base body untouched.
- `tests/building-lod.spec.ts`: fade and close/threshold regression sweeps.
- `tests/map.spec.ts`: updated LOD assertions and longer external-tile test budget.
- This report.
