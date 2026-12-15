# NUDEL — Step 4: Expo 3D дүр сонгох хэсэг

2026-11-17. Step 4-ийн локал хэрэгжүүлэлт болон автомат шалгалт дууссан. Android/iOS бодит төхөөрөмж дээрх WebView, asset ачаалалт, гүйцэтгэлийн баталгаажуулалт үлдсэн. Step 5, газрын зураг дээр дүр байрлуулах, GPS хөдөлгөөн, Cloudflare deployment эхлүүлээгүй.

## Хэрэгжүүлсэн туршлага

`/runner` дэлгэц нэг бодит 3D дүрийг navy/mint студи, гэрэлтүүлэг, зөөлөн газрын сүүдэртэй харуулна. Хурдан хэвтээ swipe болон сум дүр солино; удаан чирэлт эргүүлнэ. Нэр, байрлалын тоолуур, жижиг хөрөг, дөрвөн animation preview, найман outfit, **Use this runner**, **Equipped**, loading/empty/error/retry төлөвүүдтэй.

Каталогоос `bunny`, `captain`, `city`, `cloud`, `cosmo`, `fox`, `mint`, `ninja`, `pixel`, `robo`, `starlight`, `sunny` гэсэн 12 эх дүрийг олно. Энд бичсэн жагсаалт нь тайлангийн бүртгэл; Expo дэлгэцэд roster массив hardcode хийгээгүй. `publishing-review-runner` тестийн дүр багцаас хасагдсан. Нийт 96 хувцасны тохиргоог эх загвартай тулган шалгасан.

## Renderer ба animation

Native дээр одоо байгаа `react-native-webview`, web дээр iframe ашиглана. HTML, Three.js, shared procedural engine нь нэг локал багц; Character Lab editor, CDN болон гаднын script хэрэггүй. Native WebView-д HTML string дамжуулдаг; тусдаа файл эсвэл asset URL татахгүй. Энэ бүтэц нь төхөөрөмж дээр ажилласны баталгаа биш.

Expo талд сонголт, товчлуурууд, каталог, хадгалалт ажиллана. WebView талд зөвхөн Three.js scene болон эх `createCatalogCharacter` renderer ажиллана. Session, protocol version, request ID, дүр/outfit identity болон schema шалгадаг bridge нь renderer-ийн `applied` хариуг авсны дараа хадгалах үйлдлийг идэвхжүүлнэ. Хуучирсан хариуг үл тооно; context loss болон initialization timeout нь retry өгнө.

`idle`, `walk`, `run`, `celebrate` нь анхны procedural `update(delta, animation)`-ийг ашиглана. Animation солиход model дахин үүсгэхгүй. Outfit солиход шинэ rig үүсгээд хуучны GPU нөөцийг чөлөөлнө. Static эсвэл experimental animated GLB ашиглаагүй. Эх geometry/animation source-ийн hash Lab-тай таарч байгааг regression test баталсан.

## Каталог, хадгалалт, lifecycle

`originals-preview-1` release-ээс генератороор гаргасан offline snapshot ашиглана. Shared catalog client нь schema, хэмжээ, SHA-256 integrity шалгаж, сонгосон manifest/config болон хөргийг cache-тай ачаална. Byte cache нь 2 MiB хязгаартай; packaged snapshot өөрөө тусдаа санах ой эзэлнэ. Каталогийн metadata хуудсуудыг одоогоор бүгдийг уншина. Том remote каталогийн incremental paging нь дараагийн ажил.

AsyncStorage-ийн `nudel.equipped-runner.v1` түлхүүрт `catalogVersion`, stable `characterId`, `outfitId`, `assetVersion`, immutable manifest reference болон `animationId: idle` хадгална. Preview animation нь хадгалсан runner-ийн default idle төлөвийг өөрчлөхгүй. Дахин нээхэд каталогтой тулгаж сэргээнэ; устсан/өөрчлөгдсөн identity эсвэл эвдэрсэн хадгалалтад тайлбар үзүүлж дахин сонгуулна. Хадгалалт бүтэлгүйтвэл Equipped гэж мэдээлэхгүй.

Нэг идэвхтэй renderer л байна; бусад дүр static thumbnail. DPR 1.5 хүртэл, soft shadow нь жижиг canvas texture. Reduced motion болон тусламжийн overlay animation loop-ийг зогсооно. Дэлгэц focus-оо алдах эсвэл апп background болох үед showroom/map rendering surface unmount хийнэ. Үүний үр дүнд World руу буцахад map дахин ачаалж, camera/session төлөв reset болно.

## Өөрчлөгдсөн үндсэн файлууд

| Файл / бүлэг | Үүрэг |
| --- | --- |
| `src/app/runner.tsx` | Showroom UI, сонголт, outfit ба animation удирдлага |
| `src/characters/catalog.ts`, `repository.mjs`, `repository.d.mts` | Packaged transport, shared catalog adapter, integrity ба cache |
| `src/characters/contracts.mjs`, `contracts.d.mts`, `use-showroom.ts` | Bridge/selection contract, хадгалалт, loading болон error төлөв |
| `src/characters/viewer-html.ts`, `viewer/main.mjs` | Локал viewer HTML, studio, gesture, render loop, disposal |
| `src/components/runner/runner-viewer.tsx`, `viewer-types.ts`, `viewer-surface.tsx`, `viewer-surface.web.tsx`, `runner-thumbnail.tsx` | Native/web surface, session bridge, хөрөг |
| `src/hooks/use-screen-active.ts`, `src/app/index.tsx` | Focus/background lifecycle, map loop давхар ажиллахаас сэргийлэх |
| `src/components/navigation/runub-tabs.tsx` | TabSlot-ийн flex/minHeight/overflow тохиргоо; scroll болон dock байрлал |
| `assets/characters/snapshot.json`, `viewer.json`, `scripts/build-showroom.mjs` | Дахин үүсгэж болох offline багц |
| `tests/characters/showroom.test.mjs`, `scripts/verify-showroom-browser.mjs`, `scripts/check-bottom-nav.cjs` | Contract, integration, performance, navigation шалгалт |
| `package.json`, `package-lock.json` | Expo crypto, AsyncStorage болон viewer build хэрэгслүүд |
| `README.md`, энэ тайлан | Хэрэгжүүлэлт ба хязгаарлалтын баримтжуулалт |

2026-11-17-нд Step 4 эхлэх үеийн hash бүртгэлтэй тулгахад `premium-bottom-bar.tsx`, map config/status болон native/web map component файлууд өөрчлөгдөөгүй. `runub-tabs.tsx`-ийн layout өөрчлөгдсөн; bottom bar-ийн selected-tab spring-ийг солиогүй. Map host screen-ийн lifecycle өөрчлөлтийг дээр тайлбарлав. GPS/H3 integration, hosted map болон Lab source-д энэ үргэлжлүүлэлт өөрчлөлт хийгээгүй. Commit/push/deploy хийгээгүй.

## Бодитоор хийсэн шалгалт

2026-11-17-нд дахин ажиллуулсан:

- Expo lint — passed.
- TypeScript `--noEmit` — passed.
- Shared engine, catalog, catalog renderer, publishing болон showroom suite — **43/43 passed**.
- Одоо байгаа 390 px screenshot-ийг нүдээр шалгасан; өмнөх/дараах export хэмжээ болон хамгаалсан файлын hash-уудыг тулгасан.

2026-11-16-ны хадгалсан browser нотолгоо (`dist/character-step4/browser/`):

- Үндсэн 11 шалгалт: 12 бодит 3D дүр, дөрвөн хөдөлгөөн, rotation/swipe, 96 outfit, reload-ийн дараах хадгалалт, bottom tabs/spring, hidden surface cleanup, 320/390/430 px overflow, reduced motion, overlay pause, missing identity fallback.
- Нэмэлт дөрвөн шалгалт: storage failure, rapid switching, WebGL context recovery, Chromium touch swipe.
- `report.json`, `resilience.json` дотор page болон console error байхгүй. Бүх дүрийн screenshot болон layout зураг хадгалагдсан.
- Android/iOS/web `expo export --platform all` амжилттай; `dist/character-step4/before/` ба `after/` дотор bundle-ууд байна. Энэ нь signed native build биш. Энэ үргэлжлүүлэлт runtime код өөрчлөөгүй тул browser/export-ийг дахин ажиллуулаагүй.

## Гүйцэтгэл ба хэмжээ

Эдгээр нь desktop Chrome, 390 × 844 viewport-ийн нэг туршилтын хэмжилт. Утасны FPS, OS memory эсвэл app cold-start хэмжилт гэж үзэхгүй.

| Үзүүлэлт | Үр дүн |
| --- | --- |
| Viewer script эхэлснээс анхны model render хүртэл | Эх session 442.1 ms; дараагийн хэмжсэн session 225.6 ms |
| Model application хугацаа, 120 application | Median 30.6 ms; p95 37.5 ms; эхнийх 135.3 ms |
| Frame rate | Тогтворжсон session 60.3 FPS; олон солилтын төгсгөлд 59.0 FPS |
| p95 frame interval | 16.9 ms |
| Renderer resource count, эхлэл → төгсгөл | Geometry 3 → 3; texture 2 → 2; shader program 3 → 3 |
| Идэвхтэй rig | 1 |
| Packaged catalog snapshot | 274,107 bytes |
| Viewer HTML | 562,380 bytes; gzip 145,613 bytes |
| Packaged GLB | 0 |

Switch хугацаа нь renderer дотор model бүтээх/солих/render хийх хугацаа; хэрэглэгчийн даралтаас дэлгэц шинэчлэгдэх хүртэлх нийт latency биш. GPU resource count тогтвортой байгаа нь нийт process memory leak байхгүйг бүрэн батлахгүй.

| Bundle, шахаагүй хэмжээ | Өмнө | Дараа | Өсөлт |
| --- | ---: | ---: | ---: |
| Android Hermes bytecode | 3,951,092 | 4,877,185 | 926,093 bytes |
| iOS Hermes bytecode | 3,749,840 | 4,676,189 | 926,349 bytes |
| Web runner route chunk | 10,743 | 900,792 | 890,049 bytes |
| Бүх web JS chunk нийлбэр | 2,030,042 | 2,920,874 | 890,832 bytes |

Web entry chunk 1,116,262 bytes хэвээр; өсөлтийн гол хэсэг runner route-д байна. Native bytecode-д viewer/snapshot багтсан тул таталтын хэмжээ өссөн. Catalog evaluation болон renderer үүсэхийг showroom нээгдэх хүртэл хойшлуулсан ч native startup дээрх нөлөөг төхөөрөмжөөр хэмжээгүй.

## Дахин шалгах

```powershell
$env:RUNUB_THREE_ROOT = 'C:/Users/DELL/Documents/NUDEL-mobile/node_modules/three'
$env:RUNUB_LAB = 'C:/Users/DELL/Downloads/RunUB_Character_Lab/runub-character-lab'
node --import ./scripts/character-runtime.mjs --test tests/characters/showroom.test.mjs tests/characters/catalog.test.mjs tests/characters/catalog-engine.test.mjs tests/characters/shared.test.mjs tests/characters/publishing.test.mjs
npx expo lint
npx tsc --noEmit
npx expo export --platform all --output-dir dist/character-step4/recheck
```

Viewer source өөрчилбөл эхлээд `node scripts/build-showroom.mjs` ажиллуулна. Генератор `dist/character-management-review` release шаарддаг; suite-уудын зарим нь Step 1/3-ийн локал `dist` fixture болон Lab source шаарддаг. Цэвэр checkout дээр эдгээрийг өмнөх алхмын заавраар үүсгэнэ. Browser шалгалт нь `http://127.0.0.1:8085` дээр Expo server, суусан Chrome болон NUDEL-map-ийн Playwright package шаарддаг:

```powershell
npx expo start --web --port 8085
# Өөр terminal-д:
node scripts/verify-showroom-browser.mjs
node scripts/verify-showroom-browser.mjs --resilience
```

## Үлдсэн хязгаарлалт ба Step 5

Android болон iOS бодит төхөөрөмж энэ удаа ашиглаагүй. Тус бүр дээр offline HTML initialization, native crypto/AsyncStorage, WebView message delivery, rotation/swipe ба vertical scroll, background/resume, reduced motion, process recovery, cold startup, FPS болон memory-г шалгах шаардлагатай. Expo export эдгээрийг орлохгүй.

Remote Cloudflare catalog/publishing холбогдоогүй. Packaged snapshot шинэчлэгдэхэд одоогоор шинэ bundle хэрэгтэй. Inject хийдэг transport болон opaque identity contract нь дараа нь supported remote дүрийг UI source өөрчлөхгүй уншихад бэлэн; шинэ synthetic identity-ийн тест үүнийг repository/renderer түвшинд баталсан. Remote origin, timeout/cancellation, persistent asset cache болон том каталогийн paging нь тусдаа integration ажил.

Step 5-д ашиглах pinned selection contract болон original engine бэлэн. Бодит төхөөрөмжийн acceptance хийсний дараа map consumer ижил manifest/config-ийг уншиж, ready/set/applied/error bridge-ээр сонголтыг баталгаажуулах боломжтой. Энэ шатанд map руу сонголт дамжуулаагүй, дүр хөдөлгөөгүй, GPS ажил эхлүүлээгүй.
