# Shared Character Management System — architecture and local proof

Continuation: the [Step 3 local publishing implementation and verification](character-publishing-step3.md) now covers the CLI, staging-only Worker adapter and Character Lab draft panel. The design and implementation status below describe the earlier architecture milestone.

Prepared 2026-11-09, building on the Step 1 extraction. This is an architecture handoff with executable local contracts, catalog preparation, cache tests and export investigation. No Cloudflare resource, production system, map source, GPS, Expo screen, account or deployment was changed. No publish credentials were accessed. Nothing was committed.

## Decision

**Character Lab is the authoring authority; immutable catalog releases and assets on Cloudflare become the delivery authority for both clients.** Expo and the map must not maintain their own roster arrays or model directories. Each client implements the shared catalog reader and compatible renderer once. Subsequent compatible characters, outfits, names and thumbnails are published as data.

Keep the existing procedural engine for the original characters. Publish each outfit's complete validated appearance configuration as a versioned model reference. That reference plus a frozen engine profile identifies the same 3D character in both consumers. The unchanged engine retains exact procedural motions; the static Step 1 GLBs are optional previews only. Define an animated GLB profile for future imported/new models, but do not switch the current twelve to experimental baked exports.

This distinguishes **new content** from **new rendering capabilities**. A new character using an already-supported procedural or approved glTF profile requires no Expo/map source edit. A new shader, custom executable behavior, unsupported glTF extension, or new procedural feature requires a reviewed engine release and client update. A catalog must never download arbitrary JavaScript to bypass that compatibility boundary.

```mermaid
flowchart LR
  Lab[Character Lab: author and preview] --> Job[Authenticated publish job]
  Job --> Check[Validate and export with existing engine]
  Check --> Assets[Immutable R2 assets and catalog snapshots]
  Assets --> Review[Preview release and approval]
  Review --> Pointer[Atomic stable channel promotion]
  Pointer --> Reader[Shared catalog reader]
  Reader --> Expo[Expo roster and selected viewer]
  Reader --> Map[Cloudflare map character layer]
  Assets --> Expo
  Assets --> Map
```

## Inspection and what changes from Step 1

The actual Lab contains twelve procedural presets, one geometry builder, four JavaScript motions, and static exports. There is no remote publishing API, authoritative inventory service or catalog discovery endpoint in the inspected code. The map already uses Three.js 0.186.1; the Lab uses 0.180.0. The Expo SDK 58 app has an unconnected showroom and an existing map WebView, not a character bridge.

Step 1's extracted geometry/animation sources remain byte-for-byte unchanged: `packages/runub-characters/src/model.mjs` and `characters.mjs`, with hashes in `provenance.json`. Its root API contains the original roster and a fixed TypeScript ID union; it is now explicitly **legacy compatibility only**. New adapters must import the catalog subpaths, which do not import that roster. Fixed feature names such as `hoodie` or `idle` describe an engine capability, not a fixed set of character identities.

The package version is now **1.1.0** (additive APIs); catalog/selection schema is **2**. Those version numbers are intentionally independent.

## Implemented locally versus designed for the next step

| Prepared and tested now | Not implemented or deployed |
| --- | --- |
| Generic channel/catalog/page/manifest/selection validators and TypeScript declarations | Cloudflare Worker, R2 buckets, domains, credentials, cache/CORS rules |
| Catalog reader with injected transport/hash/cache, lazy loading and integrity checks | Native fetch/crypto/storage adapter, UI integration or actual network catalog endpoint |
| Catalog renderer accepting new IDs through the original builder | Map character layer, WebView message bridge, GPS placement |
| Deterministic local catalog/release planner and complete object-graph validation | Character Lab Publish button, authentication, remote upload, promotion or rollback execution |
| Seed release of twelve originals, eight outfits each, reusing existing images/static GLBs | Fresh-source export provenance for arbitrary edited drafts |
| Animated-GLB bake/reload investigation with numerical comparisons | Khronos validator execution, approved animated-GLB player, visual/device acceptance of baked models |

Code: `packages/runub-characters/src/catalog*.mjs` and `.d.mts`; `scripts/lib/character-release.mjs`; `scripts/stage-character-catalog.mjs`; `tests/characters/catalog*.test.mjs`. The seed CLI checks original source hashes before reusing Step 1 exports. The generic planner has no twelve-character assumption; the seed CLI is intentionally narrower until a fresh export/visual provenance gate exists.

## Catalog and asset contracts

The executable validators/declarations are the contract source. This is not a database of client source-code constants.

| Document | Required information | Fetch timing |
| --- | --- | --- |
| `channels/stable.json` or `preview.json` | `schemaVersion`, channel, monotonic generation, immutable catalog reference | Launch/focus/manual refresh, throttled |
| Catalog root | `schemaVersion`, `releaseId`, `characterCount`, immutable page references | After channel changes |
| Discovery page, at most 100 entries | Stable ID, name, asset version, thumbnail reference, manifest reference | As roster pages become visible |
| Character manifest | Stable ID, name, thumbnail, asset version, engine profile, default outfit, all outfit definitions | Before selecting/loading the character |
| Outfit definition | Stable outfit ID, name, 3D model reference, available animation descriptors, optional static preview | Included in the selected manifest |
| Model/configuration asset | Original full `AvatarConfig` JSON for procedural; self-contained GLB for the future glTF profile | Selected outfit only |

All asset references are `{ path, sha256, bytes, mediaType }`. Paths have exactly the form `objects/<sha256>.json`, `.png` or `.glb`; no arbitrary hosts, executable URLs or `../` paths are accepted. Client configuration supplies the trusted service origin. SHA-256 verifies content integrity, not publisher identity; authenticated publishing plus HTTPS establishes trust. Do not treat an R2 ETag as a content hash.

Every character has all requested fields: identity/name/thumbnail in the discovery summary; models, available animations and outfits in the linked manifest; asset version in both. Fetching a roster does not download any 3D models. The catalog is split into immutable pages from the beginning, rather than fetching the entire collection per screen. The current bounded schema supports up to 100,000 summaries; new partition/search strategies require a versioned evolution if scale calls for them.

Character IDs are opaque stable lowercase strings up to 64 characters. Preserve all twelve existing IDs. Display-name edits do not change identity. For new work, reserve an ID once in the authoring registry; never recycle deleted IDs or derive identity from a display label, array index, `custom` or Lab-local save timestamp. Outfit IDs are stable within their character; they can describe a full authored appearance, not only one of the original costume names.

`assetVersion` is the SHA-256 of the canonical manifest content excluding the `assetVersion` field. It covers thumbnail/model references, outfits, animation declarations and engine profile. A content change produces a new asset version; a catalog-order/release change does not. The complete manifest has its own hash, so the version calculation has no circular dependency. The engine profile must be immutable; a changed engine with changed output gets a new profile.

Example channel shape (hash abbreviated here only; generated files contain full hashes):

```json
{
  "schemaVersion": 2,
  "channel": "preview",
  "generation": 1,
  "catalog": {
    "path": "objects/<catalog-sha256>.json",
    "sha256": "<catalog-sha256>",
    "bytes": 293,
    "mediaType": "application/json"
  }
}
```

The final locally prepared release is `dist/character-management-review/`: **12 characters, 96 outfit configurations, 134 immutable objects, 343,135 bytes total**. Its actual root is 293 bytes and its one discovery page is 6,752 bytes. `catalog-preview.json` is a human review document, not the network root schema. `channel-proposal.json` points to the real immutable root. `publish-plan.json` lists every upload with size/hash/type/cache policy and explicitly says **`deployable: false`**. The existing 12 PNGs and static GLBs are reused; all generated copies are local publishing artifacts, not Expo or map assets. The earlier `character-management-preview` directory has the same deterministic catalog hashes.

## Stable selection and future Expo-to-map messaging

Schema-v2 selection pins content rather than resolving whatever “latest” means:

```text
schemaVersion: 2
characterId: stable authoring ID
assetVersion: exact character content version
manifest: exact immutable AssetRef
outfitId: an ID present in that manifest
animationId: an ID available on that outfit
```

Both clients load and verify that same manifest and model reference. A catalog update does not mutate the appearance of an active session or saved selection. Name edits can update discovery without forcing a running character to change. Old selections can load historical manifests even when not in the latest discovery pages, subject to explicit retirement policy and retention.

Future bridge envelopes: `nudel.character.ready` advertises supported schema/profile capabilities; `nudel.character.set` carries `requestId` and the pinned selection; `applied` acknowledges only after verification and scene attachment; `error` gives a machine-readable reason. Native keeps one authoritative selection and resends it after readiness/reload. The map and showroom reject unknown versions or unavailable animations; neither substitutes a different model silently. Increment a load token on every new selection and ignore/dispose results from superseded loads. Keep the old verified character visible until its replacement is fully ready, then swap and dispose once.

Migrate Step 1 state once by looking up its existing character/outfit in a verified schema-v2 catalog and recording the exact manifest/version. Do not map unknown/custom saved IDs to the first original. Full custom Lab saves need a separate authoring/import path. GPS, speed and geographic coordinates remain outside this contract.

## Publish Character workflow

The future Lab button submits a draft snapshot to a trusted publishing job. Credentials never appear in the Expo app, map bundle, exported catalog, browser localStorage, or a downloadable JavaScript file. The job can be a secured server/CI task; heavy rendering/export/validation need not run inside a request-limited edge Worker.

1. **Freeze and identify the draft.** Capture original authoring configuration or imported model, stable ID reservation, intended outfit changes, source/engine/exporter versions, base catalog hash and generation, and an idempotency key. Preserve the existing ID on edits. UI state is `Draft → Validating`; editing creates a new draft revision rather than mutating an in-flight job.
2. **Validate and generate.** Run the strict schemas and supported-feature checks. Build with the existing engine; render thumbnail and review views; export any requested GLBs. Validate binary structure, sizes, finite transforms, materials, bounds, clips, duration/loop behavior, disposal and unsupported dependencies. For GLB, run the pinned Khronos validator plus the parity/device gates below. Store source and output hashes and validation reports together. Reject stale thumbnail/model provenance. A failed draft remains unpublished.
3. **Prepare the new snapshot.** Load the exact base release, replace/add the selected character, retain all other entries, verify global ID uniqueness across pages and recompute content hashes. Create new immutable model/config/thumbnail/manifest/page/root objects. The initial local seed planner builds a full snapshot; the ongoing publisher's merge/rebase layer is still to be implemented. Asset versions are immutable; do not overwrite an old version in place.
4. **Upload unpublished objects.** Use restricted publishing credentials/R2 bindings to write missing `objects/<hash>.*` keys. Use conditional creation and verify an already-existing object's bytes if a retry finds it. Upload dependencies before manifests, pages and root. A partially failed job leaves only unreferenced objects and an audit record. It does not change either discovery channel. Retry with the same frozen draft/idempotency key.
5. **Verify delivery and expose preview.** Verify every referenced object's hash/size from storage and test retrieval through the actual public delivery URL with the intended CORS/cache headers. No negative-cached missing assets may remain. Promote only the `preview` pointer using its expected ETag and generation. Review the release in an isolated Expo viewer and map staging renderer: appearance, every declared outfit/motion, small devices, network failure and context recovery. `Ready for review` is a concrete release URL/hash plus validation report.
6. **Approve and promote stable.** After explicit production approval, conditionally replace only `channels/stable.json`, checking the expected prior ETag (or `If-None-Match: *` for first creation) and writing an increased generation with the approved catalog reference. The pointer update is the single publication point. If another publisher won, fail with a conflict, reload the latest catalog, rebase the draft and rerun validation/review; do not silently overwrite another character addition. Log actor, request ID, previous/new root and validation evidence.
7. **Discover in both clients.** Each client's next successful channel refresh sees the new root/page and shows the new catalog entry; the selected model loads lazily from the same immutable URL. No manual roster/source edit or map redeployment occurs for supported content. Active offline clients discover it when they next reconnect; this is not instantaneous push. Current sessions retain pinned versions unless the user selects the new one.
8. **Rollback or retire deliberately.** Rollback points stable to a previously validated root with a **new, larger generation** and the same conditional update procedure. Retain historical manifests/assets for saved selections and rollback. Retirement removes a character from discovery without reusing its ID or deleting its bytes. Emergency revocation needs a separate reviewed policy/control path; this prototype does not promise immediate offline revocation.

R2 object writes/reads are strongly consistent, but a multi-object release is not one transaction; the conditional pointer is what makes the assembled release visible atomically. R2 conditional `put` returns `null` on a failed condition, so that must be handled as a conflict, not success. [Cloudflare R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/), [conditional Workers operations](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/#conditional-operations).

## Proposed Cloudflare layout and access

Use a **new character service**, independent of the current map Pages deployment. Suggested binding names are architectural placeholders, not created resources:

- `CHARACTER_ASSETS`: immutable public-delivery objects only, initially private behind the public read Worker.
- `CHARACTER_CONTROL`: private drafts, identity reservations, jobs/audit records and mutable channel pointers. Public Worker exposes only the approved channel documents, never arbitrary private keys.
- A public HTTPS read route on a user-approved domain serves `GET`/`HEAD /objects/<hash>.<type>` and `GET /channels/{stable,preview}.json`. A separate authenticated management route handles job submission and promotion. No anonymous PUT/list/delete or bucket-origin bypass.
- Public character assets may use `Access-Control-Allow-Origin: *` with GET/HEAD, no cookies and no credentials: the art is public, including reads from a bundled viewer's origin. Management endpoints use restricted origin/authentication and never wildcard credential access. CORS is not an authorization mechanism. Validate HTTPS service origin and redirects in client adapters.

For production caching and access controls use an approved custom domain/Worker route; do not use `r2.dev` as the production endpoint. The actual domain, bucket setup and credentials are deliberately unresolved until the deployment task. The current map URL was inspected in source but was not changed or used as a publishing target. [Cloudflare public bucket guidance](https://developers.cloudflare.com/r2/buckets/public-buckets/), [R2 CORS guidance](https://developers.cloudflare.com/r2/buckets/cors/).

## Caching, failure and compatibility policy

| Condition | Required behavior |
| --- | --- |
| Immutable object success | Cache by complete hash path. Serve `Cache-Control: public, max-age=31536000, immutable`, correct Content-Type, ETag and `nosniff`. Verify bytes/length/SHA-256 before use. |
| Mutable channel pointer | Serve from direct R2 binding with `Cache-Control: no-store` and explicit cache bypass. Throttle client refresh; never store it as an immutable CDN object. A later conditional-GET implementation must correctly handle 304 and persisted state. |
| 404/5xx or partially uploaded content | Do not CDN-cache failures for the immutable namespace. Do not cache error bodies as assets. Bounded retry/backoff, keep the existing verified selection; no automatic static-GLB animation fallback. |
| Invalid JSON/schema/hash/size | Reject before replacing current state. Evict/refetch corrupt local bytes once; reject corrupt network bytes. Keep a visible retry/error state and last-good content. |
| No connection with a previous session | Restore the persisted last-successful pointer and verified immutable cache; label the catalog stale. Existing cached selection still works. |
| Cold start with no cache | Show an empty/loading/offline state. Do not invent characters or bundle a manually maintained copy of the twelve. If an offline starter pack is later required, generate it from a release automatically and version it with the same contract. |
| Missing thumbnail | Show a generic image placeholder while keeping metadata; do not hide or reinterpret the character identity. Missing model disables application of that choice. |
| Unsupported schema/engine/extension | Keep the previous supported snapshot/selection and report update-required or unavailable. Never import code from catalog data. The client advertises only implemented profiles. |
| Concurrent refresh/selection | Last-good state plus refresh generation guards; host abort/load-token guards on selection. Build one replacement, attach only if still current, dispose superseded resources. |
| Cache pressure | Host uses a bounded disk LRU, keys by hash, pins active selection/last-good catalog, deduplicates in-flight downloads, fetches portraits for visible pages and selected model only. Do not treat disk cache retention as permanent storage. |
| Catalog updates | New snapshots reuse unchanged content hashes. Do not prefetch every outfit/GLB. Explicitly refresh/reselect a changed version; an active runner remains pinned. |
| Cleanup | Mark-and-sweep from retained releases, authoring jobs and the retention policy. Preserve published historical assets initially; delete only abandoned, unreferenced staging objects after a documented grace period. Never run blanket bucket expiration over all versions. |

R2 consistency does not make CDN caches immediately coherent. Cloudflare documents that cached 404s and overwritten/deleted objects can remain visible through the cache. Immutable URLs, channel bypass and no negative caching are therefore part of publication correctness. [R2 caching caveats](https://developers.cloudflare.com/r2/reference/consistency/#caching).

The local client implements schema/integrity verification, lazy pages, in-flight deduplication, generation conflict handling, last-good fallback, corrupted-cache recovery and restoration from a persisted pointer. Its injected host transport must still supply trusted-origin enforcement, timeout, streamed byte limits, cancellation, native UTF-8 decoding if needed, persistent storage and bounded eviction. These are explicitly integration work, not hidden claims of device readiness. SHA and byte limits must be applied before renderer parsing; resource/texture/GPU budgets also require validation before expensive decode.

## GLB/GLTF preservation investigation

The existing engine was sampled; no character was recreated or manually re-rigged. `scripts/lib/bake-character-clips.mjs` assigns deterministic export-only node names, discovers the union of animated transform channels and samples the original `update` function. Every clip contains all eight animated channels so switching away from celebration resets the actor/arms correctly. Node animation is sufficient; skinned bones are not necessary for these rigid cube groups.

The full common periods are **31.4159 s** for idle/run/celebrate and **62.8319 s** for walk. The head's independent 2.6-rad/s motion makes a short repeated gait clip insufficient. The first 60-sample/s City probe exceeded the chosen 0.006 world-matrix-element error tolerance (0.01166). The investigation therefore evaluated 120-sample/s clips, including phase samples, bounce cusps and loop boundaries.

Results in `dist/character-animation-investigation/report.json`:

- All twelve GLBs export/reload with four named clips and original material colors.
- **11,472 sampled poses** across the collection; greatest absolute world-matrix-element difference from the procedural source **0.005718**. This is a numerical transform comparison, not a physical millimetre measurement or a visual equivalence guarantee.
- **35,650,648 bytes total**, about **2.97 MB per character** uncompressed, compared with 134,608 bytes for all twelve static GLBs. These exports contain full sampled motion and are deliberately not shipped in the catalog.
- Baked animation is sampled/interpolated, so it is not mathematically identical at arbitrary times. Quantized key times also affect long-term phase. The existing runtime remains the authoritative behavior.
- To mimic original transitions, a future GLB adapter must maintain a shared elapsed clock and set each active clip phase to that time modulo its period. Simply restarting each clip or adding crossfades changes the original behavior. Preserve original capped delta/resume policy; test repeated transitions and both sides of the loop seam.

The future approved export pipeline must: pin Three.js/exporter/validator versions; use a deterministic input revision and node names; include all declared clips; normalize coordinate metadata without changing appearance; embed buffers/textures in one GLB or publish and hash every dependency; reject external/untrusted URI references and unsupported required extensions; run Khronos glTF Validator; verify geometry/material/animation round trips; render comparison views on the target runtime; test memory, frame time, context loss and device appearance. Reject files with missing clips, non-finite samples, unexpected root motion, invalid bounds or budget violations. Asset compression/keyframe reduction is a later measured experiment with the same parity gates, not an automatic optimization.

GLTFExporter accepts animation clips, and the Khronos validator provides glTF structural validation; neither replaces application-specific appearance/motion tests. The validator was **not installed/run** in this architecture pass, and no baked-GLB production player or Android/iOS visual test was performed. Those remain publication gates. [Three.js GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html), [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator).

## Next implementation steps and approval boundary

1. Review this catalog/profile/retention design. Choose the service domain and production access owners when provisioning is authorized; no current endpoint is assumed to exist.
2. Implement the authoring registry and single-character draft merge/rebase flow, fresh export provenance, validator job and Lab Publish UI. The local bootstrap does not yet allow an arbitrary edited draft to reuse stale exports.
3. Implement isolated staging R2/read/publish routes and authentication after deployment approval. Test upload failures, idempotent retries, concurrent publishers, channel conflicts and rollback against staging; prove a new draft is invisible until promotion.
4. Implement one catalog adapter in Expo and one in the map, both using the same service and pinned selection. Expo consumes discovery data and the minimal viewer; the map attaches the same engine/model to its existing Three.js layer. No roster arrays or copied model directories. Verify a newly published supported test character appears in both without rebuilding either client.
5. Complete physical-device/performance/visual acceptance and the ready/set/applied/error bridge. Set production budgets from evidence. Keep all GPS work separate.
6. Prepare a concrete production release with domain/URLs, validated hashes, test results, prior-pointer ETag and rollback target; obtain explicit approval before any production publish/promotion. Reuse these approvals according to their stated scope; do not silently turn local review artifacts into a production release.

## Reproduction

Final checks: **24/24 tests passed**, including original source hashes/animation regressions, all default appearances/outfits, a future identity, 205-entry pagination, immutable versions, missing/corrupt assets, offline cache restoration and stale/conflicting channel generations. Shared package ESM/declaration build and original Lab reference build passed (the existing Lab chunk-size warning remains). Required Expo lint and TypeScript checks passed. This turn did not repeat the unchanged Expo app export; Step 1 already verified Android/iOS/web bundles. No production/Cloudflare/device test is claimed.

From NUDEL-mobile in PowerShell, using existing installed dependencies:

```powershell
$lab = 'C:\Users\DELL\Downloads\RunUB_Character_Lab\runub-character-lab'
$map = 'C:\Users\DELL\Documents\NUDEL-map'
$env:RUNUB_LAB = $lab
$env:RUNUB_THREE_ROOT = "$map\node_modules\three"
node --import ./scripts/character-runtime.mjs --test tests/characters/shared.test.mjs tests/characters/catalog.test.mjs tests/characters/catalog-engine.test.mjs
node scripts/stage-character-catalog.mjs $lab dist/character-step1 dist/character-management-review originals-preview-1
node --import ./scripts/character-runtime.mjs scripts/audit-animated-character-export.mjs
node scripts/build-character-package.mjs $lab $map
npx expo lint
npx tsc --noEmit
```

Staging refuses an existing output directory; choose a new directory under `dist` for each review. If Step 1 images/GLBs are absent, regenerate them with its browser audit before staging. Tests use synthetic future identities only as fixtures; no extra character was added to the twelve-character seed release. All generated assets/reports remain under ignored `dist/`; maintained contracts/scripts/tests and this document are in the workspace. No cloud credentials or network publishing are involved in these commands.
