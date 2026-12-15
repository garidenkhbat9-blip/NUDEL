# Character publishing — local implementation and verification

Later milestone: [Step 4 Expo showroom report](character-selection-step4.md) documents the implemented local catalog/viewer integration and remaining native-device acceptance. The status below records the Step 3 milestone.

Updated 2026-11-10. Continues the [shared character architecture](character-management-architecture.md).

The local publishing workflow is implemented and verified. The Character Lab now has a Publish Character panel that exports a frozen draft and reads a matching local validation receipt. Trusted CLI tooling generates fresh assets, merges a character into an existing catalog, validates the complete release, and supports staging, review, exact-hash approval, promotion, history and rollback.

Cloudflare resources and credentials are not configured by this work. No remote upload, deployment or channel promotion occurred. Expo's showroom and the hosted map still need catalog/viewer integration. The review character is a local test fixture, not a new live roster entry.

## Implementation

- `tools/character-publisher/prepare.mjs` builds a fresh portrait and static GLB using the unchanged procedural engine, creates all eight outfit configurations, and optionally merges them into a base release. It writes a draft-bound receipt and refuses to overwrite an existing output directory.
- `service.mjs` validates the full asset graph, preserves existing identities during ordinary publication, requires exact release approval, and conditionally replaces one channel head. Immutable commit history supports rollback with an increased generation. Retries use stable job IDs; conflicting updates require rebasing and new approval.
- `stores.mjs` implements isolated local storage and an in-memory test store. `r2-store.mjs` provides conditional R2 operations. `worker.mjs` exposes public immutable assets and channel reads, plus authenticated management endpoints enabled only for an explicitly configured staging environment.
- `policy.mjs` limits thumbnails to 256 pixels and 32 KiB, procedural configurations to 2 KiB, static previews to 64 KiB, and JSON assets to 128 KiB. It checks hashes, PNG chunk checksums, GLB structure and catalog relationships. Animated GLBs remain unsupported.
- `lab-ui/` contains the installed panel's source templates. The panel has no publishing credentials or upload capability. Receipt matching is an informational local check, not a signed server approval.

The panel was installed in `C:/Users/DELL/Downloads/RunUB_Character_Lab/runub-character-lab`. Its original main file backup is in `dist/character-step3/lab-backup/main-before-publish.ts.txt`. The installer also pauses the editor's render work while the document is hidden. Character definitions, geometry and animation sources were not changed.

The continuation fixed a race where an old receipt could mark an edited draft validated. Draft edits, closing the panel and subsequent receipt loads now invalidate pending results. It also centers the dialog despite the Lab's global CSS reset, gives its controls 44-pixel minimum targets, and makes the receipt picker keyboard-accessible.

## Local authoring and review

Run these commands from `NUDEL-mobile`, replacing the example paths and IDs for a real draft. Use a new output directory for each release. The map path only supplies installed Three.js and Playwright packages; its source is not modified.

```powershell
node tools/character-publisher/prepare.mjs --draft <draft.json> --map C:/Users/DELL/Documents/NUDEL-map --out <new-release-directory> --release-id <release-id> --base <current-release-directory>
node tools/character-publisher/cli.mjs dry-run --release <new-release-directory>
node tools/character-publisher/cli.mjs status --store <local-store> --channel preview
node tools/character-publisher/cli.mjs stage --release <new-release-directory> --store <local-store> --job <unique-job-id> --channel preview --expected-etag <current-etag-or-absent>
node tools/character-publisher/cli.mjs preview --store <local-store> --job <unique-job-id>
```

Load `<new-release-directory>/lab-receipt.json` in the Lab panel while viewing the same frozen draft. The preview CLI output includes the complete catalog hash, changes and validation report. Following review, local promotion is:

```powershell
node tools/character-publisher/cli.mjs approve --store <local-store> --job <unique-job-id> --catalog-sha <reviewed-catalog-sha256>
node tools/character-publisher/cli.mjs promote --store <local-store> --job <unique-job-id>
node tools/character-publisher/cli.mjs history --store <local-store> --channel preview
node tools/character-publisher/cli.mjs serve --store <local-store> --port 5188
```

The loopback server is read-only. Staging alone does not create a public channel pointer. For rollback, obtain the target commit from history, use `rollback --target-commit <hash>` with a new job ID and the current expected ETag, then review, approve and promote that job through the same steps. Keep historical assets.

## Verified review artifacts

`dist/character-step3/resume-release/` contains a fresh local character merged with all twelve originals: **13 characters, 104 outfits, 145 immutable objects, 371,839 bytes**. The catalog SHA-256 is `9c3d335698fe9da568c1e50aa00ad98055a00b1cddd8f04648a79d6b39d17d8d`.

This release is staged as `resume-review` in `dist/character-step3/review-store/`, without approval or promotion. Its frozen draft is `dist/character-step3/resume-draft.json`. The new identity is `publishing-review-runner`.

`dist/character-step3/panel-review/` contains the exported draft, phone and desktop screenshots and the browser test report. The harness serves the local panel templates through an in-memory Vite transform without rewriting external project source.

## Verification results

| Check | Result |
| --- | --- |
| Publishing and catalog regression suites | 23/23 passed |
| Fresh draft export and merge | Passed; all original identities retained |
| CLI staging into isolated local storage | Passed; no channel created |
| Panel browser checks | 8 checks passed; no page errors |
| Lab TypeScript and production build | Passed; existing large main-chunk warning remains |
| Expo lint and TypeScript | Passed |
| Desktop benchmark | Approximately 60 FPS, 16.9 ms p95 frame interval; no page errors |
| Resources after 96 selection switches | One character, 4 geometries, 1 texture and 5 programs before and after |

Browser checks cover exported draft content, matching and mismatched receipts, editing during asynchronous receipt loading, phone-width overflow, dialog centering, keyboard file-picker access, Escape and focus restoration. The animated-GLB regression now separately exercises animation rejection on a file below the size limit, rather than relying only on rejection of an oversized export.

Benchmark results are desktop headless Chrome at a 390×844 viewport, not Android/iOS performance evidence. Startup was about 1.60 seconds and p95 selection switching 39.5 ms in this run. See `performance-before.json` and `performance-after.json`; these single runs are not a statistical performance comparison.

## Remaining integration

The Worker and R2 adapter have local contract tests with fake bindings, not live Cloudflare acceptance. `wrangler.staging.example.jsonc` is a template with placeholder bucket names and no configured route. Live work still needs isolated resources, a delivery origin, distinct publisher/approver secrets, provider-runtime and CORS/cache verification, and review of Worker request/resource limits for larger catalogs. The CLI remote path requires an HTTPS staging service, environment-provided credentials and explicit `--allow-staging-write` for mutations.

The Lab panel currently hands off to the CLI; it does not run a remote job or display remote job progress. Rendering acceptance for arbitrary authored drafts, physical-device testing, Expo catalog/viewer integration and map character placement remain separate work. Local tests depend on the previously generated Step 1 and architecture review assets under `dist/`; regenerate those assets before running the suites from a clean checkout.
