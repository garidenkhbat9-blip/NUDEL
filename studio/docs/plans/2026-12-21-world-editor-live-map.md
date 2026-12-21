# World Editor — жинхэнэ газрын зураг: Хэрэгжүүлэх төлөвлөгөө

**Goal:** Studio-ийн World Editor дэлгэц Cloudflare-аас NUDEL-ийн 3D Улаанбаатарыг ачаалж харуулна.
**Architecture:** Vite + TS. `src/world/nudel-map/` = NUDEL map/src-ээс хуулсан (өөрчлөлтгүй) барилга/орчны модулиуд.
`src/world/map-view.ts` нь MapLibre-г үүсгэж, style/data-г `NUDEL_MAP_ORIGIN`-оос ачаална. `src/shell/` нь UI.
**Tech Stack:** Vite 8, TypeScript, maplibre-gl 6, three 0.186, maplibre-landmarks, h3-js-гүй. Тест: Vitest (цэвэр функц), Playwright (дэлгэц).
**Spec:** docs/specs/2026-12-21-world-editor-live-map-design.md

## Global Constraints
- NUDEL repo-д өөрчлөлт орохгүй. Хуулсан файлд NUDEL commit `e434052` тэмдэглэнэ.
- UI текст монголоор; модулийн нэр англиар. Өнгө: midnight/graphite, cyan #4FD8EB, ice #A9E8F5, violet #9B8CFF.
- Хийгдээгүй feature-ийг ажиллаж буй мэт харуулахгүй.

## Review Focus
1. Cloudflare хүрэхгүй/style ачаалагдахгүй → ойлгомжтой алдааны мэдэгдэл + "Дахин оролдох".
2. WebGL байхгүй → дэлгэц эвдрэхгүй, мэдэгдэл харуулна.
3. Нарийн дэлгэц (≤ 900px) → Inspector доош, цэс дээш шилжинэ.
4. Keyboard-оор бүх товч хүрэх, focus харагдах.
5. prefers-reduced-motion → камерын flyTo animation-гүй (jumpTo).

### Task 1: Төсөл ба тохиргоо
Files: package.json, vite.config.ts (proxy `/nudel-map` → https://nudel-map.pages.dev), tsconfig.json, index.html, src/config.ts
Test: tests/config.test.ts — `assetUrl('/styles/night.json')` === '/nudel-map/styles/night.json'; `VITE_NUDEL_MAP_ORIGIN` тохируулбал тэр origin-ийг ашиглана.

### Task 2: NUDEL газрын зургийн модулиуд
Files: src/world/nudel-map/* (хуулбар), trees data path-ийг `assetUrl`-аар.
Verify: `tsc --noEmit` амжилттай.

### Task 3: Map view
Files: src/world/map-view.ts — `createWorldMap(container, opts): WorldMap` (`setTheme(visual, phase)`, `resetView()`, `onStatus(cb)`), src/world/view-state.ts — цэвэр функцууд (`themeKey`, `formatCoords`).
Test: tests/view-state.test.ts.

### Task 4: Shell UI + хандалт
Files: src/shell/*.ts, src/styles/*.css. Sidebar, topbar, viewport overlays (горим, камер, координат, төлөв), Inspector хоосон төлөв.
Test: tests/e2e/shell.spec.ts — skip link, aria-label, focus, нарийн дэлгэц, алдааны төлөв (route-аар style 500).

### Task 5: Шалгалт ба хүргэлт
`npm run build`, vitest, playwright; дэлгэцийн зураг харах; web-design-guidelines review; файлуудыг хэрэглэгчийн хавтсанд бичих.
