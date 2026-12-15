# NUDEL — Run your world.

An Expo SDK 58 / React Native 0.88 foundation for a social running game. A city map, Run Orbit, ME character hub, clubhouse, and player home share a compact five-section dock.

## Run locally

```sh
npm install
npm start
```

Use the Expo terminal to open an available device or simulator. Use `npm run web` for the browser preview.

## Navigation

| Section | Route | Current behavior |
| --- | --- | --- |
| Home | `/profile` | Player passport, zero totals, equipped runner identity, future collectible explanations, and an empty adventure journal. |
| Map | `/` | Existing hosted city with no native header or slogan; compact guide and run-setup strip below the map. |
| Run | `/run` | Run Orbit, mode/goal selection, instrument and debrief previews; Crew and tracking remain unavailable. |
| Social | `/social` | Stories, Friends, Crews, Chat, Challenges, Events, and Territory with honest empty states. |
| ME | `/runner` | Real 3D runner, searchable character grid, outfit portraits, animation previews, saved selection and collection/economy previews. |

The legacy `/explore` route redirects to World. Native uses `react-native-webview`; web uses an iframe with the same URL. The source is centralized in `src/components/world/map-config.ts`. Route state is retained across tabs; map/showroom rendering surfaces unmount when hidden or backgrounded to avoid competing render loops. Returning to the map reloads its unchanged URL and resets its camera/session state.

## Architecture

- `src/theme/tokens.ts`: palette, typography, spacing, layout, radii, and motion.
- `src/components/ui/`: typography, buttons, selectors, sheets, icons, reveals, and static orbit artwork.
- `src/components/navigation/runub-tabs.tsx`: custom Expo Router dock.
- `src/components/world/`: platform-specific map integration and loading/error feedback.
- `src/components/run/run-instrument.tsx`: active and post-run preview boundaries.
- `src/components/runner/runner-viewer.tsx`: typed bridge and minimal bundled 3D viewer, with native/web surfaces.
- `src/characters/`: catalog adapter, saved-selection contract and original-engine viewer host.
- `assets/characters/`: generated offline catalog and self-contained viewer; rebuild with `node scripts/build-showroom.mjs`.
- `src/components/social/community-scene.tsx`: conceptual crew-pennant composition.
- `src/components/profile/collection-seal.tsx`: explorable future collectible emblems.
- `src/hooks/use-reduced-motion.ts`: OS reduced-motion preference and subscription.

GPS recording, accounts, H3 capture, multiplayer and saved activity history are not implemented. Character/outfit selection persists locally and updates the ME dock portrait after a successful save; run setup remains temporary UI state. Original runners have free development access. Wallet balances, purchases, entitlements and progression are not connected; economy screens are explicitly labelled previews with disabled purchase actions.

## Checks

Character tooling: see the [local publishing workflow](docs/character-publishing-step3.md), [Step 4 showroom report](docs/character-selection-step4.md), and [Step 4.1 ME hub report](docs/me-hub-step41.md). Expo showroom integration is implemented locally; native device acceptance, remote publishing and map character integration remain pending.

```sh
npx tsc --noEmit
npx expo lint
npx expo export --platform all --output-dir dist/v3-verification
```

Export verifies JavaScript and asset bundling; it does not produce signed native apps or replace device testing. See [the V3 delivery note](docs/runub-v3.md) for changes, verification results, and limitations. Compacting the hosted map's own controls needs the [separate proposed map-side task](docs/proposed-map-embedded-mode.md); no embedded-mode API is assumed or enabled here.

Pre-V3 restore point: `refs/runub/before-v3-20261029-100957` (includes all earlier uncommitted work). The original `refs/runub/before-living-interface` reference also remains. This task changes only `NUDEL-mobile`; the map and Character Lab projects remain outside its scope.
