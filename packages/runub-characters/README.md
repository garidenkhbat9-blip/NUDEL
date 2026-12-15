# RunUB shared characters

Current integration: Expo consumes the catalog APIs and procedural renderer in its local showroom. See the [Step 4 report](../../docs/character-selection-step4.md) for validation and remaining native-device checks. The hosted map and remote delivery are not integrated; the historical Step 1/2 status below describes those earlier milestones.

Version **1.1.0** adds the catalog architecture described in `docs/character-management-architecture.md`. For new integrations use `./catalog`, `./catalog-client`, and `./catalog-renderer`. These entry points accept catalog-defined character IDs and do not import the bundled roster. The root entry and the original renderer/export entries below remain **legacy Step 1 compatibility APIs**, not the future source of roster discovery. No client is connected yet.

| New entry | Responsibility |
| --- | --- |
| `./catalog` | Strict schema-v2 channel, paginated catalog, manifest, selection and engine-configuration validators; string identities |
| `./catalog-client` | Injected transport/hash/cache; lazy discovery, integrity checks, last-good snapshots and pinned selection loading |
| `./catalog-renderer` | Render any validated catalog identity with the unchanged procedural engine |

The catalog client is a platform-independent **prototype**, not an installed native network/storage adapter. Supply a trusted bounded `read`, SHA-256 function, byte cache, and an explicit capability list. Browser environments can use its default UTF-8 JSON decoder; a native host can inject `decodeJson`. Persist the last successful pointer and call `restore(pointer)` before refresh for cold offline use. The host must implement cancellation, trusted HTTPS origin/redirect rules, timeouts, bounded reads and cache eviction. Only advertise profiles with an implemented renderer; the GLB profile is defined but its production renderer is not implemented here.

Use `scripts/stage-character-catalog.mjs` for the **local-only** authoring bootstrap; it produces a publishing plan marked `deployable: false`. It reads the actual Lab presets and reuses Step 1 images/GLBs. The release planner validates the complete local object graph. The current bootstrap intentionally refuses changed Lab sources until matching exports/provenance have been regenerated. It is not the future Publish button or a remote publisher. The generic planner is tested with new IDs and 205-entry fixtures.

`scripts/audit-animated-character-export.mjs` and `scripts/lib/bake-character-clips.mjs` investigate baked GLBs by sampling the existing engine; their output is experimental and is not referenced by the catalog or substituted for the live procedural motions.

## Legacy Step 1 APIs

Reusable preparation only. Nothing imports this package into Expo or the hosted map yet.

`src/characters.mjs` and `src/model.mjs` are the original Lab's definitions and builder with TypeScript types erased. `provenance.json` records SHA-256 checksums of both source and output. No geometry, palette, fitting, proportions, motion equations, or disposal behavior was redesigned. The editor, CSS, browser storage, controls, camera, and scene were not copied.

The package has three independent entries:

| Entry | Purpose | Environment |
| --- | --- | --- |
| `@nudel/runub-characters` | Immutable catalog, IDs, strict state validation, appearance resolution | Plain JS / Expo / browser; no Three.js import |
| `@nudel/runub-characters/renderer` | `createCharacter(state)` returning `root`, `update(seconds, animation)`, `dispose()` | A host with Three.js and a rendering surface |
| `@nudel/runub-characters/export` | `exportStaticGlb(state)` returning an ArrayBuffer | Browser/offline export tooling; dynamically loads exporter |

Three.js is an optional peer for catalog-only consumers and required for the renderer/export entries. The target version is the map's existing **0.186.1**, supplied once by its host. Structural and visual extraction fidelity was also verified on the original **0.180.0**. Do not bundle a second Three.js into the map. The package is private and was not installed, published, or added to Expo dependencies.

```js
import { createCharacterState } from '@nudel/runub-characters';
import { createCharacter } from '@nudel/runub-characters/renderer';

const state = createCharacterState('city'); // Uses this character's original outfit.
const character = createCharacter(state);
scene.add(character.root);
character.update(deltaSeconds, state.animation);
// On replacement/unmount:
character.dispose();
```

Changing an outfit requires disposing and rebuilding the character. Changing animation only requires passing the new animation ID to `update`; it must not rebuild the model. All 12 default appearance configurations are preserved. `update` retains the original 0.07-second maximum delta, phase behavior, instantaneous motion changes, and secondary head/accessory motion. These are hierarchical rigid meshes, not skinned bones or AnimationMixer clips. Pausing means skipping updates. Locomotion does not move the root through the world.

## Stable v1 state

```json
{
  "schemaVersion": 1,
  "catalogVersion": "runub-originals-v1",
  "characterId": "city",
  "outfitId": "runner",
  "animation": "idle"
}
```

- `characterId`: `city`, `starlight`, `mint`, `ninja`, `sunny`, `bunny`, `fox`, `robo`, `cosmo`, `pixel`, `cloud`, `captain`. IDs are not display names or array indexes.
- `outfitId`: `runner`, `hoodie`, `armor`, `jacket`, `suit`, `ninja`, `skirt`, `captain`. This is the original **costume silhouette**, not an entire saved appearance. It changes only `AvatarConfig.costume`. The character supplies its original colors, hair, face, headwear, accessory, backpack and proportions.
- `animation`: `idle`, `walk`, `run`, `celebrate`. The Lab's “Party” button maps to `celebrate`.
- Unknown versions, extra fields, missing fields and unknown IDs are rejected by `parseCharacterState`. Keep the previously valid selection on a rejected message; do not silently substitute another character.
- `custom` and `saved-<timestamp>` are Lab-local identities, not members of this catalog. Its `runub-avatar-v1` JSON export and permissive `safeAvatar` save migration are separate formats, not bridge validators. A future custom appearance schema must represent all features explicitly.
- v1 represents whole state, so it is safe to resend after viewer readiness. It contains no coordinates, speed, account identity, entitlement, persistence or network transport. No bridge listener is installed in Step 1.

## Regeneration and verification

From the NUDEL-mobile root (PowerShell; requires existing Lab/map dependencies):

```powershell
$lab = 'C:\Users\DELL\Downloads\RunUB_Character_Lab\runub-character-lab'
$map = 'C:\Users\DELL\Documents\NUDEL-map'
node scripts/prepare-characters.mjs $lab
$env:RUNUB_LAB = $lab
$env:RUNUB_THREE_ROOT = "$lab\node_modules\three"
node --import ./scripts/character-runtime.mjs --test tests/characters/shared.test.mjs
$env:RUNUB_THREE_ROOT = "$map\node_modules\three"
node --import ./scripts/character-runtime.mjs --test tests/characters/shared.test.mjs
node scripts/build-character-package.mjs $lab $map
node scripts/verify-character-browser.mjs $lab $map
npx expo lint
npx tsc --noEmit
npx expo export --platform all --output-dir dist/character-step1/expo
```

The browser audit writes 12 neutral-pose `.glb` files, 12 PNG portraits, two lineup sheets and a report under `dist/character-step1/`. Static GLBs retain mesh transforms and colors but intentionally have **zero animation clips**. They are optional snapshots, not the recommended runtime source. The portraits use the Lab's portrait framing and lights; the harness does not copy its full editor stage.

Generated build outputs are ignored by Git. The reproducible package, extraction scripts and tests are the maintained deliverables. After any original Lab edit, regenerate deliberately and review the hash, structural and visual results before changing `catalogVersion`; do not silently change the meaning of an existing version.

See `docs/character-integration-step1.md` in NUDEL-mobile for measured budgets, integration decisions and exact next steps.
