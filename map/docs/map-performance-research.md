# Map pan latency and frame rate: research — 2026-12-22

Question: how do Strava and other Mapbox GL / MapLibre GL maps stay smooth while panning, and what makes new areas appear quickly? What should NUDEL map (phone WebView) and Studio (desktop admin) change?

Sources: MapLibre GL JS `main` at commit [`f729cc8`](https://github.com/maplibre/maplibre-gl-js/tree/f729cc8da421e0bb6631cbed991e8a790ef941bc) (v6.23.1). Line numbers below refer to that commit; `ML/` = `https://github.com/maplibre/maplibre-gl-js/blob/f729cc8da421e0bb6631cbed991e8a790ef941bc/`. Installed versions: map 6.15.0, studio 6.23.0 (from the `package-lock.json` files). Every behaviour cited here exists in both (`zoomLevelsToOverscale` = 4 since 6.0.0, per `ML/CHANGELOG.md`).

## Summary

1. A new area shows up once its tiles are **fetched, parsed and laid out in the worker, then uploaded**. Most of the delay is worker CPU and main-thread hops, not the network: OpenFreeMap serves versioned tile URLs that are cached long term.
2. By default MapLibre uses **one** web worker outside Safari, and that worker runs its tasks **one at a time**. Every vector tile, both GeoJSON tree sources and the DEM work wait in that single queue.
3. In **Studio, every OpenFreeMap tile goes through a custom protocol** (`studio-tiles://`), so each one makes a worker → main thread → worker round trip and gets a mask pass on the main thread. That main thread is also busy with three.js. This is the most likely cause of the lag.
4. With MapLibre's default `zoomLevelsToOverscale: 4`, at z15–18 each split tile asks for its z14 parent again. In Studio, every one of those requests goes through the main-thread protocol.
5. Worker layout cost per tile grows with the number of layers on each source-layer. About 100 layers read `transportation` (61 from the base style, 41 kinetic road layers). Lane, edge and centre lines are invisible below z15.8 but are still built from z14.5.
6. The facade layer calls `queryRenderedFeatures` on the main thread (10–80 ms per call, per its own comment) after each batch of tile arrivals. That delays Studio's protocol replies further.
7. Strava publishes little about client-side map performance. Its posts show Mapbox vector tiles for the base map, raster overlays requested in parallel, and CDN plus cache in front of its own tile server.
8. Several options do **not** help with pan latency: `fadeDuration`, `refreshExpiredTiles`, `maxParallelImageRequests` and `crossSourceCollisions`. `prefetchZoomDelta` does not exist in GL JS.

## How Strava and others do it (cited)

- **Strava's base map comes from Mapbox vector tiles. Its own overlays are raster tiles fetched in parallel.** "Instead of generating map images ourselves, we rely on Mapbox". The client fetches Mapbox vector tiles and Strava heat rasters side by side and then overlays them. ([Strava Engineering, Personal Heatmaps, 2022](https://medium.com/strava-engineering/personal-heatmaps-f51d15a0db2b))
- **Strava's mobile maps use Mapbox's native Mobile Maps SDK**, not a WebView. This is from a vendor page, not a Strava post. ([Mapbox showcase](https://www.mapbox.com/showcase/strava))
  - The native SDKs offer tile **prefetch**: a low-resolution tile at the current zoom minus a delta is rendered "as soon as possible" at some bandwidth cost. ([MapLibre Native `setPrefetchZoomDelta`](https://maplibre.org/maplibre-native/android/api/-map-libre%20-native%20-android/org.maplibre.android.style.sources/-source/set-prefetch-zoom-delta.html))
  - GL JS has no such option: a code search finds no `prefetchZoomDelta` in maplibre-gl-js.
- **Server side:** Strava's static map service sits behind CloudFront and Memcached. The 90th-percentile time was 125 ms with a warm tile cache and 450 ms cold after optimisation. ([Serving Maps for the World's Athletes, 2016](https://medium.com/strava-engineering/serving-maps-for-the-worlds-athletes-902e2db1cb52))
- **Style restraint:** Strava's style thins road labels "by road classification and street length" and tones down POIs. ([Tailoring Maps for Strava Athletes](https://medium.com/strava-engineering/tailoring-maps-for-strava-athletes-a5a45fdab453))
- **No first-party Strava post on GL JS pan performance was found.** Everything below comes from MapLibre and Mapbox sources.
- **The MapLibre pipeline:** "Ideally the event loop and render frame run at 60 frames per second, and all of the heavy work of tile loading happens asynchronously inside a web worker." The worker parses each tile and then builds buckets "for each layer family". (`ML/developer-guides/life-of-a-tile.md`)
- **Placeholders while loading:** loaded parent or child tiles are kept on screen while the ideal tiles load (`ML/src/tile/tile_manager.ts` `_updateRetainedTiles`, l.710–760).
- **Load order:** covering tiles are sorted by distance to the centre (`ML/src/geo/projection/covering_tiles.ts` l.385).
- **Cancelling:** pending requests are cancelled while zooming (`cancelPendingTileRequestsWhileZooming`, default `true`, `ML/src/ui/map.ts` l.589).
- **Mapbox's performance guide:**
  - Render and update time scale with the number of sources, layers and vertices.
  - Combine layers.
  - Set explicit `minzoom`/`maxzoom` so filters aren't evaluated where no features can match.
  - Layers that share `type`, `source`, `source-layer`, `zoom`, `filter` and `layout` "are automatically grouped and rendered faster".
  - Prefer vector tiles to GeoJSON.
  ([Mapbox GL JS performance](https://docs.mapbox.com/help/troubleshooting/mapbox-gl-js-performance/))
- **MapLibre's large-data guide:** convert large GeoJSON to vector tiles, lower the GeoJSON source `maxzoom` from its default of 22 (sic: the code default is 18, see below), and simplify styling (`ML/docs/guides/large-data.md`).
- **OpenFreeMap:**
  - TileJSON `maxzoom` is 14. Tiles use versioned URLs such as `/planet/20261220_080001_pt/{z}/{x}/{y}.pbf` ([TileJSON](https://tiles.openfreemap.org/planet)).
  - "specific version URLs are cached long term". There are no request limits, and Cloudflare is in front ([openfreemap README](https://github.com/hyperknot/openfreemap), [openfreemap.org](https://openfreemap.org/)).
  - So the network is not the main lever. Re-requests are HTTP-cache hits.

## MapLibre options that affect tile latency (defaults from source)

| Option / API | Default | Effect | Source |
|---|---|---|---|
| `setWorkerCount(n)` | 1 (Safari: min(cores/2, 3)) | Number of workers. Must be set before any map is created. | `ML/src/util/worker_pool.ts` l.114–117; `ML/src/index.ts` l.131–152 |
| Worker task queue | serial | "process() flow to one at a time" | `ML/src/util/actor.ts` l.180–195 |
| Why 1 worker | — | Bing A/B tests on desktop and tablet only. The review warned that the cost is "slower time to load many tiles, such as during panning to a new area". | [PR #2354](https://github.com/maplibre/maplibre-gl-js/pull/2354) |
| Custom protocol (`addProtocol`) | — | A request from the worker is sent to the main thread (`MessageType.getResource`), and the handler runs there. | `ML/src/util/ajax.ts` l.262–275 |
| `zoomLevelsToOverscale` | 4 | Vector tiles between source maxzoom (14) and `maxZoom − 4` are **split**. Each split tile requests the z14 parent again, parses it, slices it and re-encodes it (LRU of 1000 results). `undefined` = classic overscaling. | `ML/src/ui/map.ts` l.457–469, 592; `ML/src/tile/tile_manager.ts` l.589–590; `ML/src/source/vector_tile_source.ts` l.346–359; `ML/src/source/vector_tile_worker_source.ts` l.74–105, 183–208 |
| `maxZoom` | 22 | With the default overscale setting, splitting runs up to z18. | `ML/src/ui/map.ts` l.516, 547 |
| `setSourceTileLodParams(maxZoomLevelsOnScreen, tileCountMaxMinRatio, sourceId?)` | 9.314, 3.0 | Fewer, lower-zoom tiles toward the horizon when pitched. | `ML/src/ui/map.ts` l.3224–3253; `ML/src/geo/projection/covering_tiles.ts` l.133–168 |
| `maxTileCacheZoomLevels` / `maxTileCacheSize` | 5 / null | Cache size = tiles in view × 5. `maxTileCacheSize` can only lower it (min). Affects revisits only, not new areas. | `ML/src/tile/tile_manager.ts` l.487–495; `ML/src/util/config.ts` l.38 |
| `cancelPendingTileRequestsWhileZooming` | true | Already optimal. | `ML/src/ui/map.ts` l.589 |
| `fadeDuration` | 300 | Label fade only. | `ML/src/ui/map.ts` l.575 |
| `refreshExpiredTiles` | true | Re-requests tiles after expiry. Irrelevant with versioned OFM URLs. | l.534 |
| `maxParallelImageRequests` | 16 (8 per frame while throttled) | **Images only** (raster tiles, sprites). Vector tiles are not throttled. | `ML/src/util/config.ts` l.36–37; `ML/src/index.ts` l.155–173 |
| `pixelRatio`, `canvasContextAttributes.antialias` | devicePixelRatio, false | Fill-rate (frame rate), not tile latency. | `ML/src/ui/map.ts` l.536 |
| GeoJSON source `maxzoom`, `buffer`, `tolerance` | 18, 128, 0.375 | The worker builds geojson-vt tiles up to `maxzoom`. | `ML/src/source/geojson_source.ts` l.201, 237–238 |
| `prefetchZoomDelta` | — | Not in GL JS. Native SDKs only. | code search; MapLibre Native docs above |

## App-specific recommendations (ranked by expected effect on pan latency)

"Verified" means the mechanism is confirmed in source or docs. The size of the gain is my inference until measured.

1. **Studio: stop sending every tile through `studio-tiles://`.**
   - Today `maskTileRequest` (`studio/src/world/tile-mask.ts`) rewrites every OFM `.pbf`. Each tile then:
     - hops to the main thread (verified: `ajax.ts` l.262–275);
     - is fetched there;
     - runs `maskTile` (a `VectorTile` parse) whenever any building is hidden.
   - With split tiles this happens once per z15–18 tile, not once per z14 tile (verified: `vector_tile_source.ts` l.346–359).
   - Fix: copy the map's pattern in `map/src/published-world.ts`. Rewrite only tiles whose bounds overlap a hidden building's box (`overHidden`) and let the rest load directly in the worker. Keep the `?studio-mask=N` cache-buster only for those tiles.
   - Expected effect: the largest single gain in Studio (inference).
2. **Use more workers: call `setWorkerCount(2)` (phones) or `3` (desktop Studio) before `new Map`**, in `map/src/main.ts` and `studio/src/world/map-view.ts`.
   - Verified: the default is 1 outside Safari, the queue is serial, and PR #2354 names panning to a new area as the cost.
   - That single worker serves openmaptiles, the 5 MB + 1.7 MB tree GeoJSON and both DEM sources.
   - The value is inference. Measure first tile and idle time after a fling on a mid-range Android phone.
3. **Cut worker layout work for road markings** (`map/src/road-markings.ts`):
   - Give the `edge-`, `lanes-`, `median-`, `oneway-` and `centre-` layers `minzoom: 15.8`. They are fully transparent below that (`fade(15.8, …)`) but are built from z14.5 today.
   - Give `curb-` and `asphalt-` `minzoom: 14.6`.
   - Verified: Mapbox guide on explicit min/max zoom; the per-layer-family build in life-of-a-tile.md.
   - Optional: hide the base style's road casing and fill layers where the kinetic asphalt covers them (from z15.4), so they aren't built twice (inference; check visually).
4. **Make the tree GeoJSON cheaper** (`map/src/runub-trees.ts`):
   - The `*-active` helper circle layers have **no minzoom**. Give them the trees' `minZoom` (13.5 and 14).
   - Set `maxzoom: 14` on both GeoJSON sources (default 18; the large-data guide says to lower it).
   - Longer term, ship the trees as vector tiles or PMTiles instead of 6.7 MB of GeoJSON (large-data guide "Vector Tiling").
   - First check that maplibre-landmarks' `TreesLayer` only needs features at or above its `minZoom` (open question).
5. **Throttle facade discovery** (`map/src/buildings/building-architecture.ts`):
   - Each tile-arrival burst after a pan triggers a full-screen `queryRenderedFeatures` (10–80 ms, main thread), coalesced over only 16 ms.
   - Run discovery after a quiet window: no `sourcedata` for about 200 ms, or on `idle`.
   - Better: query only newly loaded tiles (`querySourceFeatures` with the tile's bounds), so the main thread stays free for tile uploads and, in Studio, for protocol replies (inference).
6. **Lower the overscale and split depth:**
   - Set `maxZoom: 19` (the app never needs 22). Splitting then stops at z15 and z16–19 overscale.
   - A/B against `zoomLevelsToOverscale: undefined` (classic overscale, as before 6.0).
   - Verified: mechanism and option. Trade-off per the JSDoc: polygon-centred labels and `queryRenderedFeatures` results change.
   - Facade `tileCutEdges` already reads `tile.z`, but re-test window edges at tile cuts.
7. **Load fewer tiles at pitch 58°:** `map.setSourceTileLodParams(4, 2, "openmaptiles")` after `style.load`. Verified API; values are inference. Tune them against how far the horizon should stay detailed.
8. **Studio frame rate: copy the map's `pixelRatio: min(dpr, 2)` and `antialias: dpr < 2`.**
   - Studio uses full devicePixelRatio and always turns on MSAA (`studio/src/world/map-view.ts` l.258–266).
   - This is frame rate, not latency. It also frees main-thread time (inference).
9. **Smaller items:**
   - **Studio animated objects:** `objects-layer.ts` redraws the whole map at 30 fps while an animated object is on screen. Pause animation while `map.isMoving()` (inference).
   - **Bigger tile cache for revisits:** `maxTileCacheZoomLevels: 8` makes panning back instant, at a memory cost in the WebView (verified mechanism).
   - **Studio start-up:** tiles wait up to 4 s for `setMaskFootprints` (called after `await library.load()`). Call it with `[]` before the library loads.
   - **Map start-up:** tiles wait up to 2.5 s for `world.json`. Start-up only; leave as is.
10. **Not worth changing for latency:**
    - `fadeDuration`, `refreshExpiredTiles`, `crossSourceCollisions`, `maxParallelImageRequests` (images only).
    - `validateStyle: false` (the style is validated once at load, not per pan; inference).

## Open questions

- No on-device measurements yet. Record these before and after each step:
  - `idle` time after a fixed `panBy`;
  - frame rate during a fling (render-event counter from `ML/test/examples/display-performance-metrics.html`);
  - `collectResourceTiming: true` for per-tile network versus parse time.
- How does maplibre-landmarks 0.6 `TreesLayer` read its source (`querySourceFeatures` per frame or on events)? I didn't read `node_modules`.
- Does `setTerrain` toggling on `moveend` (`map/src/terrain/mountains.ts`) reload or re-render vector tiles? Not checked in source.
- Is the best worker count for Android WebView 2 or 3? PR #2354's data had no mobile users.
