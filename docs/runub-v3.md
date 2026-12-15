# RunUB V3 — The living game world

## Direction and implementation

The V3 shell gives the city priority and gives each of the other experiences a distinct game composition. Midnight and mint frame the launchpad, sage frames the character showroom, lavender signals community, and the player passport uses mint with faceted collectible emblems. Artwork is original code-native SVG geometry; no map or character assets were fabricated.

The existing five Expo Router destinations and legacy `/explore` redirect remain. No dependencies were added, and no external project was modified.

### World: less shell, more city

- Removed the entire native top header, duplicate RUNUB wordmark, permanent slogan, and full-width Start Run section.
- Added a compact action strip below the map: World guide, city label, and a 48-point mint Start Run action that opens setup.
- All native controls remain outside the map’s touch rectangle. No native overlay covers the hosted branding or controls.
- Reduced the dock’s normal-text height from 74 points to 56 points (48-point items plus 8 points of vertical padding). Removed its border and large selected pill; the selected icon, label, and short underline now carry the state.
- The map source, URL, native WebView callbacks, retry behavior, and web iframe are unchanged. `TabSlot` continues to retain visited screens with `detachInactiveScreens={false}`. No new source, key, injection, message bridge, or map query flag was introduced.

The new shell is designed to put roughly 75–85% of common portrait viewports toward the map. This is a layout target, not a screenshot measurement. Actual visible city area also depends on safe insets, font scaling, and the hosted map’s own controls. Enlarged text may wrap the action strip deliberately rather than clip it.

### Run: the launchpad and instrument

- An original Run Orbit offers a tactile, explicitly labelled instrument-preview action. It does not start or record a run.
- Solo, Explore, and Recovery walk remain selectable; Crew is visibly disabled. Optional duration goals remain local preview state.
- Instrument and Debrief previews are separately accessible. Switching phases returns the scroll position to the top and respects reduced motion.
- The active instrument emphasizes distance, elapsed time, pace, and a clear not-recording/GPS-off status. Pause, Resume, and Finish remain disabled.
- The debrief uses a warm matte story ticket, a conceptual finish emblem, unavailable metrics, and reserved territory/XP, split, character-celebration, share, and replay areas. It contains no invented run route or reward.

### Runner: the originals showroom

- An asymmetric sage display stage, edition lettering, and empty plinth provide a spacious home for the real character renderer.
- Outfit, Hair, Face, and Extras selections reveal their future purpose and change the stage accent. They do not pretend to equip an item.
- The twelve presets are described as existing in the separate Character Lab, not loaded into the app. The information sheet explains future rotation and Idle / Walk / Run / Celebrate support.
- `RunnerStage` keeps its genuine `preview` / `runnerName` boundary. Use This Runner is disabled, and no appearance is saved.

### Social: the clubhouse

- Original crew-pennant artwork introduces the community without inventing a crew or player.
- Stories, Friends, Crews, Chat, Challenges, Events, and Territory each have distinct editorial empty states and clearly unavailable service actions.
- Asymmetric crew/challenge entry panels select the appropriate section and scroll it into view.
- Route sharing is described as future opt-in behavior. Typed privacy defaults use private routes, hidden endpoints, and no live-location sharing. These are integration requirements, not an implemented backend.

### Profile: the player passport

- A mint player pass replaces the old dark identity card. Distance is the main statistic; run and hex totals are secondary.
- XP, level, and seasons remain unavailable. All-time totals stay honestly at zero.
- Three faceted collection concepts open explanatory sheets; none appears earned or unlocked.
- A vertical adventure-journal layout replaces the generic empty history row. Existing links to Run and Runner remain.

## Motion, accessibility, and performance

- Brief dock translation/underline feedback, a 110 ms Orbit press, lightweight press depth, and 260 ms content reveals. No continuous decorative animation loops or additional 3D renderers.
- Reduced motion removes transforms from press feedback and disables animated scrolling/reveals. Static decorative angles are not animations.
- Minimum 48-point primary, selector, utility, and dock touch targets. Disabled service actions expose disabled semantics. Run modes expose checked radio states; section/tab selectors expose selected states.
- Wrapping headers, control groups, and collections; natural text wrapping; important numeric readouts fit their available width. Horizontal section selectors scroll within their own boundary.
- Secondary text was darkened after contrast calculation. Muted text on the five light surfaces ranges from 4.88:1 to 5.72:1; checked violet, green, and coral text combinations also exceed 4.5:1. This is not a complete accessibility audit.
- The map remains memoized and persistent. Real-device memory usage, frame rate, WebGL behavior, and OS background recovery still need runtime testing.
- Web now renders fallback text while fonts load instead of returning an empty root. Native retains its existing splash-until-fonts behavior. This also allows HTTP checks to verify actual server-rendered screen content.

## Restore point

`refs/runub/before-v3-20261029-100957`

Commit: `847c68942f3d77f16044e40671701a6dc106f645`.

The snapshot includes existing tracked and untracked application work. It was created with a temporary Git index and did not change the user's staging area or checked-out branch. The earlier foundation restore point remains available too.

## Actual changed files

Modified:

- `src/app/_layout.tsx`, `index.tsx`, `run.tsx`, `social.tsx`, `runner.tsx`, `profile.tsx`
- `src/components/navigation/runub-tabs.tsx`
- `src/components/run/run-instrument.tsx`
- `src/components/runner/runner-stage.tsx`
- `src/components/ui/primitives.tsx`, `selection.tsx`
- `src/theme/tokens.ts`
- `src/types/experience.ts`
- `README.md`

Added:

- `src/components/run/run-orbit.tsx`
- `src/components/social/community-scene.tsx`
- `src/components/profile/collection-seal.tsx`
- `src/components/ui/game-mark.tsx`
- `docs/runub-v3.md`
- `docs/proposed-map-embedded-mode.md`

The V3 comparison is against the snapshot above, not the repository's initial commit. Earlier foundation work remains uncommitted exactly as before.

## Validation — 2026-10-29 completion pass

Verified the latest source, including the web font fallback and explicit selected/checked accessibility attributes added after the earlier export.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed with no diagnostics. |
| `npx expo lint` | Passed with no diagnostics. |
| `git diff --check` | Passed; Git emitted only LF-to-CRLF normalization notices. |
| `npx expo export --platform all --output-dir dist/v3-verification` | Passed: Android and iOS Hermes bundles, web client/server bundles, and assets exported. This is not a signed native build. |
| HTTP route checks against the local Expo server | `/`, `/run`, `/social`, `/runner`, and `/profile` returned HTTP 200 with their expected screen content. `/explore` returned HTTP 200 and an HTML document; client-side redirect behavior remains unverified. |
| Original hosted map endpoint | HTTP 200 at the unchanged URL in `map-config.ts`. This checks availability, not WebGL rendering. |

No application code or dependencies needed changes during this completion pass.

Visual verification remains blocked by the environment. The earlier attempt recorded a missing computer-use sandbox helper (`codex-windows-sandbox-setup.exe`) and a missing browser native pipe. In this completion session, the computer-use skill was inspected, but its required `node_repl` runtime and browser automation tools were not exposed. No screenshots were captured, and no Android/iOS device or emulator was tested. HTTP checks and bundle exports do not verify touch interactions, browser console output, actual map rendering, or map camera persistence.

## Remaining work

GPS recording, genuine character rendering/selection, H3 capture, accounts, multiplayer, messaging, events, earned rewards, and saved history remain intentionally unimplemented. There are no fake players, run records, rewards, notifications, or functional-looking service actions.

Next: verify the five screens on a small Android phone and an iPhone, including enlarged text, reduced motion, sheets, repeated navigation, map gestures, offline retry, and map camera persistence. The separate proposed map-side embedded layout is documented in `proposed-map-embedded-mode.md`. After visual/device acceptance, integrate the genuine Character Lab; scope GPS recording and its permissions/persistence separately.
