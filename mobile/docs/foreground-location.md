# Foreground location

`useForegroundLocation({ enabled: true })` is ready for an Expo Router screen consumer. It starts only while that screen is focused and the app is active. Disable it with `enabled: false`. Unfocus, background, disable, or unmount removes the watch and timer; late asynchronous results are ignored. Expo's one-shot current-position promise has no cancellation handle.

The hook requests foreground permission, asks for `Accuracy.High`, obtains a current fix, and watches updates (1-second minimum interval on Android, no distance filter). It returns `location`, `status`, `canAskAgain`, `servicesEnabled`, `error`, `retry()`, and `bridgePayload`. No coordinates are generated, cached, persisted, or recorded. OS-marked mock readings are rejected.

`location` contains the latest real latitude/longitude (degrees), accuracy (meters), heading (direction of travel clockwise from north, not compass orientation), speed (meters/second), and original timestamp (Unix milliseconds). Unavailable accuracy, heading, or speed is `null`. A retained reading is not necessarily usable: check `status === 'ready'`.

Readings older than 15 seconds are `stale`; accuracy over 50 meters or unavailable accuracy is `poor-accuracy`. Fresh valid readings recover automatically. Acquisition has a 20-second timeout state while the watch continues waiting. Permission and service availability are rechecked every 5 seconds while watching. Denial or disabled services stops the watch. After changing settings, resume the screen or call `retry()`. Denied permission is requested again only on explicit retry and only when `canAskAgain` permits it.

The JSON-safe map payload is `{ type: 'nudel.location', version: 1, status, location }`. Its location is `null` unless ready. `createMapLocationPayload(state)` checks freshness again immediately before serialization. Consumers must clear usable location on non-ready status.

The map WebView/iframe enables this hook after a `nudel.location.ready` version 1 handshake from the configured map. Web messages validate both origin and iframe source; native messages validate the map URL. The sibling `NUDEL-map` receiver prefers these payloads, falls back to browser geolocation when the bridge is unavailable, and respects host inactivity/permission denial. Its shared Three.js layer draws a floating gold pin, interpolates updates, and centers only on the first valid fix. Stale or inaccurate fixes are hidden.

The run screen uses the existing foreground hook while active and a module-scope Expo TaskManager location task when the app is backgrounded. Both sources normalize and filter fixes through the shared route writer. Each accepted point is appended to SQLite inside an exclusive transaction; chronological ordering, the route filters, and a per-run timestamp uniqueness constraint prevent duplicate foreground/background writes. Distance and duration are stored on the run row.

The SQLite database contains `runs` and `route_points`. An active run is recovered with its saved route on app restart; older duplicate active sessions are marked interrupted. Completed runs are not resumed and the launchpad lists saved runs. No account or remote database is used.

The Expo Location config enables iOS location background mode and Android background location plus its location foreground service. Start Run requests foreground permission before explaining/requesting background permission; on Android, the OS may require the user to grant "Allow all the time" in Settings. A development build is required; Expo Go does not support background location. Background updates may stop if the user force-quits the app or the device vendor restricts background execution. No guarantee is made for OS-terminated runs.

Targeted checks: `node --test tests/location/foreground-location.test.mjs` and `tests/location/route-recording.test.mjs`, `npx expo lint`, and `npx tsc --noEmit`. Physical-device background behavior, permission prompts, and GPS precision still require Android/iOS acceptance. The sibling map source must be deployed to the configured hosted map for route-line updates in production.
