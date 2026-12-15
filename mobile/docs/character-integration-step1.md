# NUDEL character integration — Step 1 handoff

Prepared and verified on 2026-11-09. Step 1 is complete; integration is not enabled.

The original Lab is at `C:/Users/DELL/Downloads/RunUB_Character_Lab/runub-character-lab`. The map at `C:/Users/DELL/Documents/NUDEL-map` was inspected read-only. Neither project's source was changed. Expo screens, navigation, map WebView, GPS, dependencies and lockfile were not changed. No commit, deployment, remote upload or bridge message was made. Pre-existing working-tree changes were left in place.

## Actual architecture and identities

The Lab is a standalone Vite/TypeScript application using Three.js **0.180.0**. The map uses Three.js **0.186.1**, MapLibre **6.15.0**, and `maplibre-landmarks` **0.6.0**. Expo is SDK **58**, React Native **0.88.0**, with `react-native-webview` **14.0.1** already installed.

| Original file | Actual responsibility |
| --- | --- |
| `src/characters.ts` | Twelve full `AvatarConfig` presets, palette and option lists, legacy save validator |
| `src/model.ts` | `buildCharacter(config)`, shared cube geometry, color materials, costume/hair/headwear/face/accessory construction, procedural animation, cleanup |
| `src/portraits.ts` | Renders real models to 196×236 PNG data URLs using one existing renderer |
| `src/main.ts` | Editor UI, camera, lighting, localStorage, selection effects, JSON/PNG/static-GLB exports |
| `src/style.css` | Editor presentation only |

These are **procedural Three.js meshes**, not twelve GLB/GLTF model assets. The existing `test-results/appeal/export.glb` is a prior static export, not the source of the collection. The models require no textures, image atlases, downloaded meshes, bones, skeletons or morph targets.

Every runner shares one `BoxGeometry(1,1,1)` internally. Each visible cube is a separate mesh, scaled/rotated/positioned under groups. Materials are `MeshStandardMaterial`, roughness 0.72, flat shading, shared by color within one character. Hair-fitting, enclosed hats, layered eyes, headphones, and backpack/accessory offsets are already implemented in the original source and preserved in the extraction.

| Stable ID | Display name | Default outfit | Hair | Headwear | Extra | Meshes / triangles |
| --- | --- | --- | --- | --- | --- | --- |
| `city` | City Runner | runner | ponytail | headband | none | 55 / 660 |
| `starlight` | Star Scout | skirt | buns | crown | cape | 62 / 744 |
| `mint` | Mint Explorer | jacket | swept | cap | backpack | 61 / 732 |
| `ninja` | Neo Ninja | ninja | spiky | headband | scarf | 59 / 708 |
| `sunny` | Sunny Dash | runner | puff | sun | none | 67 / 804 |
| `bunny` | Bunny Beats | hoodie | bob | bunny | headphones | 67 / 804 |
| `fox` | Fox Sprint | hoodie | swept | fox | tail | 59 / 708 |
| `robo` | Byte Bot | armor | none | robot | none | 52 / 624 |
| `cosmo` | Cosmo Kid | suit | short | helmet | backpack | 59 / 708 |
| `pixel` | Pixel Pop | jacket | bob | beanie | headphones | 67 / 804 |
| `cloud` | Cloud Walker | hoodie | puff | none | wings | 56 / 672 |
| `captain` | Run Captain | captain | short | cap | cape | 61 / 732 |

The full customization vocabulary is retained: eight costumes, eight hairstyles, eleven headwear options, six faces, eight accessory choices including `none`, independent backpack, six colors, and three proportion parameters. There are no separate outfit assets to load. An outfit is generated in the same hierarchy as its runner. Arbitrary slider/gear combinations can still intersect; the original Lab is not a cloth or collision solver.

## Reusable files and prepared assets

`packages/runub-characters/` is the new reusable module:

- `src/characters.mjs`, `src/model.mjs`: only the two original reusable source files, with TypeScript types erased; generated `.d.mts` declarations accompany them.
- `src/index.mjs` and declarations: immutable catalog, stable IDs, strict state parser, default-state creator, appearance resolver. This entry has no Three.js or browser imports and is suitable for Expo's selection state.
- `src/renderer.mjs` and declarations: small host-independent lifecycle adapter; validates update arguments, preserves the original builder, exposes root/update/dispose.
- `src/export.mjs` and declarations: optional dynamic browser GLB exporter; constructs a fresh canonical idle pose and disposes it after export.
- `provenance.json`: SHA-256 of original source bytes and generated runtime files. Extraction is reproducible with `scripts/prepare-characters.mjs`.
- `README.md`, `package.json`: usage, strict contract, regeneration commands and a Three.js 0.186.1 peer dependency. Catalog-only consumers do not require that peer. Nothing has been installed into either app.

Verification/export tooling is in `scripts/character-runtime.mjs`, `scripts/build-character-package.mjs`, `scripts/verify-character-browser.mjs`, and `tests/characters/`. The test resolver borrows already installed Three.js versions; it is not production code.

Generated artifacts under **`dist/character-step1/`**:

| Output | Contents |
| --- | --- |
| `portraits/` | Twelve genuine 196×236 PNG portraits, named by character ID |
| `glb/` | Twelve static, neutral idle-pose GLBs, named by character ID |
| `lineup-r180.png`, `lineup-r186.png` | Reviewed all-character contact sheets on the original and map runtimes |
| `browser-report.json` | Visual parity, GLB round-trip results, actual draw counts and sizes |
| `metrics-r180.json`, `metrics-r186.json` | Per-character geometry, material and bounds measurements |
| `module-build/` | Production ESM package build; Three.js remains external |
| `nudel-runub-characters-1.0.0.tgz` | Installable local package archive, 14.8 kB packed / 46.6 kB unpacked; not published |
| `lab-build/` | Isolated reference build of the existing Lab, only for build verification; not imported by Expo |
| `expo/` | Android/iOS/web production export of the unchanged Expo app |

`dist/` is ignored by Git; maintained code and regeneration scripts live outside it. These generated GLBs and PNGs are optional delivery assets, not additional sources of character identity. No GLB export replaces the animated procedural runtime.

## Animation compatibility and export feasibility

`idle`, `walk`, `run`, `celebrate` are the actual animation IDs. “Party” is only a UI label for `celebrate`. All twelve characters support all four motions through the same update function.

The hierarchy is root → actor → head/arms/legs/body, with a trailing group under the body for secondary accessories. The code rotates rigid limb pivots, tilts the head, bobs the actor, and sways trailing accessories. It advances a closure-local elapsed clock with a maximum 0.07-second delta. There is no skeleton, `AnimationClip`, root locomotion or animation state machine. Mode changes change frequency immediately and preserve elapsed time; they are not blended. Rotation/selection bounce in `main.ts` are preview effects, not part of the shared character animation.

The **recommended runtime path preserves this exact animation function** in both browser rendering surfaces. Expo native cannot render a Three.js Group directly as a React Native view. A minimal dedicated WebView viewer provides a browser renderer, while the data-only entry remains usable by native UI. The map already has a Three.js host suitable for the same Group. A native GLView adapter remains a separate device-tested alternative, not something Step 1 proves or installs. [Expo SDK 58 WebView documentation](https://docs.expo.dev/versions/v58.0.0/sdk/webview/) and [GLView documentation](https://docs.expo.dev/versions/v58.0.0/sdk/gl-view/).

Static GLB export is verified for all twelve. GLTFLoader round trips preserve mesh counts, world transforms and material colors within 1e-5. All outputs contain **zero animation clips**, as explicitly intended. The new exporter consistently uses idle at time zero rather than the Lab UI's arbitrary current pose. It does not include the studio, camera or lights.

Animated GLB is feasible later by sampling the animated groups into node translation/quaternion tracks and supplying clips to GLTFExporter. A skeletal re-rig is not required for rigid node animation. This is not implemented in Step 1: unnamed groups/duplicate display names need deterministic track bindings; head/limb/accessory frequencies need deliberate seam handling; sampling rate, file size and original-motion parity need measurement. A short looping clip will not automatically preserve all of the original independent sine waves. [Three.js GLTFExporter documentation](https://threejs.org/docs/pages/GLTFExporter.html).

## Performance and fidelity findings

- **52–67 meshes/draw calls**, **624–804 triangles**, **10–14 materials** per original preset. All twelve simultaneously total **725 meshes / 8,700 triangles** before any map or scene work. Shadows can add render passes. Triangle count is low; draw-call and scene traversal overhead are the first risks.
- Geometry buffers total **840 bytes per character** because all cubes share one geometry. This is not total memory: materials, meshes, matrices, JS objects, shader programs, framebuffers and WebGL contexts add overhead. Separate characters currently own separate resources.
- The shared production ESM chunks total approximately **30.0 kB raw / 9.7 kB gzip**, including the optional export wrapper, **excluding Three.js and its exporter**. The original Lab main bundle is **545.22 kB / 140.75 kB gzip**, with a separate **34.59 kB / 10.16 kB gzip** GLTFExporter chunk; its size warning supports keeping the editor out of Expo. Those Lab numbers include editor code and are not a measured future viewer bundle.
- Twelve generated static GLBs total **134,608 bytes**; individual files **10,260–12,336 bytes**. Twelve PNG portraits total **115,205 bytes**; individual files **7,875–11,129 bytes**. No Draco/KTX/texture pipeline is needed for these current assets.
- Use one live selected character, cached static picker portraits and one viewer renderer. Do not create twelve WebViews or WebGL canvases. Suspend hidden preview/map animation, cap device pixel ratio, avoid continuous full-map redraws for off-screen actors, and dispose replaced rigs exactly once. Two continuously rendering WebViews (map plus showroom) would carry additional memory/battery cost.
- Do not optimize by flattening the entire character: that would destroy animated pivots. Later batching can merge same-material cubes **within each rigid animated group**, validated against these snapshots. No geometry/material optimization was applied now.
- The model is **Y-up, faces +Z, feet approximately y=0**. Original overall heights range **2.9629–4.0622 model units** including headwear. These are stylized units, not established human metres. Apply a consistent parent scale after deciding the map presentation scale; preserve relative proportions.
- Extracted and original code render **pixel-identically within each tested Three.js version** for all 12 × 4 sampled poses. Between 0.180.0 and 0.186.1, canonical portrait RGBA channels differ by at most **7/255**, mean absolute difference **0.515/255**. Both lineups were visually reviewed; identity, silhouette, features and palettes are retained. This does not establish exact cross-version pixel equality or map lighting parity.
- Matching appearance also requires intentional light setup, tone mapping, exposure and output color space. The Lab uses sRGB output and ACES filmic tone mapping at exposure 1.08. Do not change the whole map renderer to achieve a showroom look without a separate map review.

## Stable Expo-to-map state contract

The executable contract and complete ID lists are in the package README and `src/index.mjs`/`src/index.d.mts`.

```json
{
  "schemaVersion": 1,
  "catalogVersion": "runub-originals-v1",
  "characterId": "city",
  "outfitId": "runner",
  "animation": "idle"
}
```

`characterId` selects the original preset, not a roster index. `outfitId` changes only its original `costume` field; it does not discard its colors, face, hair, headwear, accessory, backpack or proportions. `createCharacterState(id)` automatically chooses that character's original outfit. `animation` does not imply position or speed.

The receiver must call `parseCharacterState` on decoded data. Invalid/missing/extra fields, unknown versions/IDs, and Lab-local `custom` or `saved-*` identities are rejected. Preserve the last valid state on rejection and report an error. There is no automatic silent migration. The Lab's existing `runub-avatar-v1` export remains a separate full-appearance format.

For the later transport implementation, wrap this payload in `nudel.character.set` with a request ID; add `nudel.character.ready`, `nudel.character.applied` and `nudel.character.error` replies. Agree the envelope schema during that step. Resend the full state after readiness/reload and ignore stale acknowledgements. Validate the expected origin/source for iframe messages and navigation destinations for WebView. No such endpoint/listener/handshake currently exists. Position and GPS belong in a separate future contract.

## Exact next integration steps — not performed

1. Adopt this package as the single maintained character source for both consumers. Select a local workspace/file dependency or a separately versioned private package in the next task. Keep `catalogVersion` immutable for shipped appearance data. Do not independently hand-edit extracted copies.
2. Build a minimal viewer using the renderer entry with **Three.js 0.186.1**, the same version as the map. Include only a canvas, camera, lights, lifecycle and a validated state receiver. Use original portrait/studio settings as a visual reference and fit the camera to the selected character's animated bounds. Package the viewer assets for Expo with an explicit offline/loading strategy; choose bundled vs hosted delivery in that task. Do not embed the full Character Lab.
3. Mount that viewer in `src/components/runner/runner-stage.tsx` through a native WebView and web-specific surface. Keep the roster/selection in Expo; use the data-only package and generated portraits. Maintain one preview across selection, dispose/rebuild on appearance changes, update motion without rebuilding, pause while hidden, and respect reduced motion. Add validated persistence separately from transient animation state.
4. After the viewer works locally, implement the ready/set/applied/error transport on both ends and test cold load, rapid selection, navigation, reload, offline failure, stale acknowledgements and unsupported versions. The current map WebView has no character bridge; do not assume sending a state message already works.
5. In a separately authorized **map change**, add a dedicated `LayerModule`/`ModuleLayer` using the map's existing `maplibre-landmarks` context and single Three.js dependency. Its local API supports `onAdd(context)`, `place(origin)`, `frame(timeMs)`, `onRemove()`, and `context.requestRepaint()`. Add the shared root to the module scene, update motion from frame delta, and dispose on removal. Test at a fixed anchor first, without GPS.
6. Use the existing `localPosition(origin, [lng, lat], elevation)` conversion: local axes are X east, Y up, Z south, units metres. Put geographic placement, consistent scale and heading on an outer parent, leaving the animated actor hierarchy intact. For a model facing +Z, clockwise geographic heading in radians maps to local Y rotation `Math.PI - heading`. Verify terrain/ground placement, visibility, zoom transitions, style changes, context restoration, and day/night lighting.
7. Run Android/iOS physical-device acceptance and profile GPU calls, frame times, memory, thermal/battery behavior and context loss with the map and showroom navigation. Set the live-avatar budget from device evidence. Only after that scope GPS-driven placement as another task; Step 1 does not alter GPS.

## Validation results

| Check | Result |
| --- | --- |
| Original source/output SHA-256 verification | Passed |
| Shared contract, geometry, colors, transforms, all motions and 96 character/outfit pairings | Passed on both Three.js versions |
| Original seven regression tests (including 264 hair/headwear/eyewear and 88 fringe combinations) | Passed on both versions |
| Combined model/contract suite | **13/13** on 0.180.0 and **13/13** on 0.186.1 |
| Headless Chromium visual parity | All twelve × four sampled motions, both versions, zero page errors |
| Static GLB export/reload | Twelve per version passed; final twelve map-version exports saved |
| Package production ESM build and consumer TypeScript declarations | Passed |
| Local `npm pack` | Passed; 13 package files, no app or Lab editor included |
| Original Lab typecheck with its own TypeScript 5.9.3 and production Vite build | Passed; existing large-chunk warning noted above |
| `npx expo lint` | Passed |
| `npx tsc --noEmit` | Passed |
| `npx expo export --platform all --output-dir dist/character-step1/expo` | Passed: Android/iOS Hermes and web bundles |
| `git diff --check` | Passed; only Git line-ending notices |

Browser rendering was verified on desktop Chromium, not Android/iOS devices. The Expo export verifies bundling of the unchanged app; it is not a signed native build or proof of the future WebView adapter. The map was not built or changed because there is no map integration in this step. No throughput/FPS claim for a real map/device is made.
