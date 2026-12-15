# Proposed separate task: compact mobile map controls

This is a proposal only. V3 did not modify NUDEL-map, deploy Cloudflare changes, inject CSS/JavaScript, add URL flags, or introduce a messaging API.

## Why the app shell cannot finish this part

The map owns the RUNUB branding, 3D control, Normal/Neon, Auto/Day/Night, Center, Zoom, information, and its existing settings presentation. V3 removes duplicate native chrome and expands the WebView, but changing the size or placement of the controls inside it requires a map-side change. Covering them with native buttons would break access and gestures; that approach was deliberately excluded.

## Proposed map-side implementation

1. Add a first-class responsive embedded presentation in the map project, with an explicit, documented activation contract chosen during that task. No activation parameter or bridge is assumed to exist today.
2. Keep one compact identity inside the map. Put style and environment options in a compact, accessible sheet or popover that remains reachable with one clear utility control. Retain the selected states and every existing capability.
3. Keep immediate camera actions reachable with comfortable touch targets, avoid collisions at narrow widths, and account for the actual WebView viewport rather than the full device screen.
4. Keep attribution and necessary information accessible. Preserve camera state and avoid unnecessary render-loop or WebGL changes.
5. Validate the hosted page both standalone and embedded at 320, 360, 390, and 430 CSS-pixel widths, plus enlarged text. Test pan, rotate, zoom, center, 3D, styles, time modes, sheet dismissal, and focus handling.
6. Only after the actual contract is implemented and tested should a separately authorized mobile change enable it. Preserve the existing working map source until that integration is accepted.

A WebView resize does not prove the controls are compact, and an HTTP 200 does not prove WebGL rendered. Capture real device screenshots and verify repeated tab switching before claiming this follow-up is complete.
