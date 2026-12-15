# RunUB living interface — foundation delivery

## Design direction

Calm interface, playful world. Midnight navy gives World and Run their cinematic focus; pearl and soft mist give Social, Runner, and Profile room to breathe. Space Grotesk headlines and large instrument readings provide hierarchy. Mint marks primary actions and selection; violet, coral, and gold are restrained accents. Original line icons and static orbit illustrations provide continuity without continuous animation or substitute character models.

## Screens and navigation

The custom Expo Router dock connects World (`/`), Run (`/run`), Social (`/social`), Runner (`/runner`), and Profile (`/profile`). It has labelled touch targets, selected-state accessibility metadata, safe-area margins, and a short active-pill transition. `/explore` remains a redirect to World.

- **World:** the original Cloudflare city remains the main content. A compact brand/city header, information sheet, and run-setup action frame it. Native uses WebView with JavaScript and storage enabled; web embeds the same URL. Existing map controls remain inside the map. Loading, network failure, and native renderer interruption have feedback and retry handling.
- **Run:** preparation supports Solo, Explore, and Recovery walk with optional duration goals. Labelled instrument and summary previews use unavailable metrics instead of fabricated data. Pause, Resume, Finish, and Start are disabled until tracking exists. Preview navigation is implemented.
- **Social:** five selectable sections provide editorial empty states for Activity, Friends, Crews, Challenges, and Events. No people, posts, events, or completed activities are fabricated.
- **Runner:** an empty showroom and category selectors prepare the character integration. `RunnerStage` accepts a `preview` and `runnerName`; no Character Lab files or replacement models are imported. The reference to twelve presets describes the separate collection, not connected assets.
- **Profile:** a future identity panel, zero totals, unavailable XP/level, future achievement collection, and empty history. Includes links to Runner and Run and an information sheet.

## Shared components and interactions

`Label`, `Body`, `Heading`, `Badge`, `Action`, `IconButton`, `Page`, `PageTop`, `Reveal`, `Divider`, and `SectionRow` are shared primitives. `Selection`, `InfoSheet`, `Icon`, and `Orbit` provide selectors, dismissible modal information, iconography, and static brand artwork.

Motion uses brief opacity/translation reveals and a dock selection transition. Press feedback is lightweight opacity. The reduced-motion hook starts conservatively, reads the OS preference, subscribes to changes, and disables transition duration when requested. There are no continuous decorative animation loops.

The completion pass added wrapping page headers, allowed the profile illustration to share narrow-screen space, and completed the disabled run-control group with Resume and wrapping controls. These changes still require visual checks on device.

## Files delivered

- App routes: `src/app/_layout.tsx`, `index.tsx`, `run.tsx`, `social.tsx`, `runner.tsx`, `profile.tsx`, and the `explore.tsx` redirect.
- Navigation: `src/components/app-tabs.tsx`, `app-tabs.web.tsx`, and `navigation/runub-tabs.tsx`.
- Shared UI: `src/components/ui/{primitives,selection,info-sheet,icon,orbit}.tsx`.
- Feature boundaries: `src/components/world/{world-map.tsx,world-map.web.tsx,map-config.ts,map-status.tsx}`, `src/components/run/run-instrument.tsx`, and `src/components/runner/runner-stage.tsx`.
- Design and types: `src/theme/tokens.ts`, `src/types/experience.ts`, `src/hooks/use-reduced-motion.ts`, and `src/hooks/use-color-scheme.web.ts`.
- Configuration and branding: `app.json`, `package.json`, `package-lock.json`, `eslint.config.js`, `assets/images/runub-icon.png`, and `assets/images/runub-mark.png`.
- Handoff: `README.md` and this document.

Saved pre-redesign reference: `refs/runub/before-living-interface` (`b56a8414339defca5527b8fcf7126d56358d20ae`). No map-project or Character Lab files were edited, copied, or rebuilt.

## Verification — 2026-10-29

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed after the completion edits. |
| `npx expo lint` | Passed after the completion edits. |
| `npx expo export --platform all --output-dir dist/verification` | Passed: Android and iOS Hermes bundles, web client/server bundles, and assets exported. This is not a signed native build. |
| HTTP route smoke checks | `/`, `/run`, `/social`, `/runner`, `/profile`, and `/explore` all returned HTTP 200 and HTML. This does not exercise client interactions or prove the redirect executes. |
| Original hosted map endpoint | HTTP 200. |

An earlier route smoke request returned HTTP 500 while the export and development server were bundling concurrently. After export completed, a fresh request and the full six-route smoke check passed. No source change was needed to resolve that transient response.

Browser visual verification could not run: browser discovery reported no available browser, and native computer use reported a missing native pipe (`os error 2`). No screenshots were captured. No phone or emulator was connected. Consequently, visual layout, actual WebGL/WebView rendering, touch navigation, console behavior, map persistence across real tab changes, and native performance are not certified by this delivery.

The original hosted map URL returned HTTP 200. This verifies endpoint availability only, not successful 3D rendering. Code inspection confirms the same source URL and a retained tab screen; runtime reload behavior still needs device verification.

## Limits and next milestone

GPS tracking, H3 capture, authentication, social services, progression, saved history, and genuine character rendering remain intentionally unimplemented. Browser iframe failures are limited by cross-origin browser behavior: an HTTP error document can fire `onLoad`, so web loading feedback is not proof that the city rendered successfully.

First run device acceptance checks on Android and iOS: small screens and enlarged text, all tabs and selectors, modal dismissal, reduced motion, map gestures/styles, offline retry, and camera persistence when returning to World. Then implement real run recording as a separate milestone with permission handling, pause/resume/finish state, reliable persistence, and a defined foreground/background policy. Integrate the genuine Character Lab through `RunnerStage` in a separately scoped change.
