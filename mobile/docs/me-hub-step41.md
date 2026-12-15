# Step 4.1 — ME character hub

Updated 2026-11-18. The existing Expo showroom now sits inside a game-style ME hub. Home, Map, Run, ME and Social retain their existing routes. The ME dock uses a neutral identity until a valid saved runner is available, then displays that runner's catalog portrait. Browsing does not change the equipped portrait.

## Implemented behavior

- One real procedural 3D runner remains mounted while switching between hub sections. Characters provides search, all/equipped filters and a virtualized three-column grid, expanding to four columns at 480 px. Outfits uses 96 versioned static portraits generated from the twelve original runners. Animations previews idle, walk, run and celebrate without rebuilding the model.
- Equipment is saved locally only after the renderer acknowledges the selection. Reload restores the character and outfit. Home and Run show the saved identity. Returning to ME restores both parts of the saved selection together, including when the current preview already uses the equipped outfit.
- Collections, coins, XP and purchase states are previews. The balance is unavailable; purchases remain disabled. Previewing confirmation, insufficient balance or unlock never writes a wallet, grants an item or changes the equipped selection. Free development access is distinct from ownership.
- Light/dark appearance, reduced motion, offscreen rendering pause, overlay pause and existing route/background lifecycle behavior remain supported. Other characters and outfits use static thumbnails.

## Continuation fixes

Browser regression testing reproduced an outfit reset: returning from Animations to ME changed equipped Pixel Pop armor to the default jacket. Character and outfit now restore in one state update; a no-op selection retains the loaded model. Regression coverage includes returning from both the current runner and another previewed runner.

The new hub browser harness also now accepts omitted `aria-disabled` on enabled React Native Web buttons and reads the actual image inside the navigation portrait wrapper. A duplicate import was removed, leaving lint clean.

## Verification

Validation artifacts live under `dist/step41/`; these generated files are local evidence rather than committed fixtures. Browser scripts require a running Expo server on port 8086, installed Chrome and the local NUDEL-map Playwright package.

```powershell
npx expo lint
npx tsc --noEmit
node --test tests/characters/economy.test.mjs
$env:RUNUB_THREE_ROOT = 'C:/Users/DELL/Documents/NUDEL-mobile/node_modules/three'
$env:RUNUB_LAB = 'C:/Users/DELL/Downloads/RunUB_Character_Lab/runub-character-lab'
node --import ./scripts/character-runtime.mjs --test tests/characters/showroom.test.mjs tests/characters/catalog.test.mjs tests/characters/catalog-engine.test.mjs tests/characters/shared.test.mjs tests/characters/publishing.test.mjs
node scripts/verify-game-hub.mjs
node scripts/check-bottom-nav.cjs
npx expo export --platform all --output-dir dist/step41/export-after
```

The 43 character/catalog/publishing tests passed on November 17. The three economy/thumbnail tests, Expo lint and TypeScript passed again on November 18. Final browser and export results from the interrupted session have been recovered and checked against their local artifacts.

### Completed hub browser and export checks

The final November 17 hub browser run passed all nine checks with no recorded page errors (`dist/step41/hub/report.json`): catalog search and selection; equipped navigation portrait; one viewer session across sections and animations; saved outfit/portrait restoration after reload; three/four-column grids at 320/390/520 px; returning to ME from the current runner; returning from a different previewed runner; dark appearance and reduced motion; and economy previews that never transact or modify equipment. An earlier run timed out during concurrent export work; the successful rerun completed after export finished.

The saved 320 px collection, dark ME hub and purchase-preview screenshots were visually reviewed on November 18. The collection fits within the viewport, the dock remains visible, and purchase previews explicitly identify their fixture status and unavailable wallet.

The November 18 navigation rerun (`node scripts/check-bottom-nav.cjs`) completed with exit code 0 and no app JavaScript errors. All five routes passed at 320/360/390/430 px, including minimum touch targets, plate non-overlap, loaded artwork and selected spring endpoints. Programmatic navigation, map source retention, inactive-map suspension, Run/ME preview state retention, rapid selection, browser back, all direct URLs, reduced motion, keyboard activation and the web safe-area fallback also passed. Screenshots are saved under `.expo/nav-refinement/`. A server restart interrupted the first attempt; the completed run used the restarted Expo server after it reported ready.

The November 17 Android/iOS/web export completed successfully in `dist/step41/export-after`. These are JavaScript/asset exports, not signed native builds. Comparing the existing `export-before` and `export-after` artifacts gives these uncompressed sizes:

| Bundle | Before | After | Increase |
| --- | ---: | ---: | ---: |
| Android Hermes bytecode | 4,877,186 bytes | 5,190,040 bytes | 312,854 bytes |
| iOS Hermes bytecode | 4,676,191 bytes | 4,989,136 bytes | 312,945 bytes |
| All web JavaScript chunks | 2,920,874 bytes | 3,223,474 bytes | 302,600 bytes |

The 96 static outfit previews occupy 280,433 bytes in `assets/characters/outfits.json` (about 274 KiB). They add no live thumbnail renderers.

### Renderer measurements

The saved Step 4.1 regression report measures approximately 60.3 FPS in the settled session and 59.7 FPS after 120 model applications. The p95 frame interval is 16.9 ms. Geometry, texture and shader-program counts remain at 3, 2 and 3 respectively, with one active rig. The first session reaches its initial model render in 299.9 ms; a subsequent session records 156.9 ms. These measurements describe desktop Chromium, not native-device startup, memory or performance.

The earlier Step 4.1 showroom regression artifacts contain eleven core checks and four resilience checks with no recorded page or console errors. They cover all twelve runners and 96 outfits, gestures, storage failures, rapid switching and WebGL recovery. These are desktop Chromium checks, not native-device acceptance.

## Boundaries

The map URL/configuration, native/web map components, activity lifecycle hook, original model/character engine, bundled viewer and catalog snapshot match the protected hashes captured at Step 4.1 start. The map host screen does not match its starting hash; its current layout uses a compact action strip and must not be described as unchanged.

Android/iOS physical-device testing remains outstanding, including native WebView initialization, gestures, background/resume, storage, safe areas and performance. JavaScript/asset exports do not replace signed builds or device acceptance. No wallet backend, purchases, GPS tracking, map character placement or remote catalog delivery is implemented by this step.
