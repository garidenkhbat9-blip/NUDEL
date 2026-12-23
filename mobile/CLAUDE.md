# NUDEL-mobile

@AGENTS.md

## Төсөл
NUDEL бол бодит GPS гүйлтийг 3D газрын зураг, 3D дүр, H3 газар эзэмшилтэй холбосон
гүйлтийн апп (төгсөлтийн судалгааны prototype).
Энэ хавтас: Expo / React Native апп (Expo SDK 58, React Native 0.88, React 19.3).

Холбоотой хавтсууд:
- `NUDEL-map` — MapLibre GL JS газрын зураг, Cloudflare Pages (https://nudel-map.pages.dev).
  WebView-оор ачаалагдана. Playwright-ийн суулгац ч эндээс зээлэгддэг.
- `runub-character-lab` — 3D дүрийн asset, хэрэгслүүд.

Нэршил: төслийн нэр **NUDEL**. Хэрэглэгчид харагдах бүх газарт NUDEL гэж бичнэ. `RunUB`
гэсэн хуучин нэр зөвхөн дотоод файлын нэрэнд (`packages/runub-characters`, `runub-tabs.tsx`)
үлдсэн; тусгай даалгаваргүйгээр тэдгээрийг сольж болохгүй.

## Дүр нээх, даалгавар, эвент (`src/progress/`)
- `content.ts` — Studio-гоос publish хийсэн `world/content.json`-ийг уншина. Офлайн бол сүүлд
  уншсан хуулбар, огт байхгүй бол `runners.json`-ийн км.
- `progress.ts` — цэвэр функц: км тоолох (2:30/км-ээс хурдан бол машин гэж үзэж тооцохгүй),
  даалгавар, эвент, нээгдсэн дүр. `store.ts` — AsyncStorage (`nudel.progress.v1`), React hook.
- Нэг нээгдсэн дүр буцаж түгжигдэхгүй.
- Түр зогсоолт: SQLite `run_pauses` хүснэгт. Зогссон үеийн хугацаа, зам, нутаг тооцогдохгүй
  (`routeSegments`).
- Газрын зураг руу `nudel.missions` v1 мессежээр очих цэгүүдийг илгээнэ.
- `stride` өнгө апп нээгдэхэд утасны өдөр/шөнийн горимоор сонгогдоно. Цэнхэр дээрх текст
  `stride.onBlue`, `stride.card` биш.

## Хэл
- Хэрэглэгчтэй **монголоор** харилц. Тайлан товч, ойлгомжтой байна.
- Апп-ын бүх UI текст монголоор. Run дэлгэцийн текст `src/constants/run-copy.ts`-д байна.
- **Фонтын хатуу дүрэм:** Space Grotesk-д монгол Ө/Ү байхгүй. Тоонд л ашиглана
  (`type.number`). Үг бүрийг Golos Text-ээр (`type.text*`). Зөрчвөл текст эвдэрнэ.

## Командууд
```bash
npx expo lint                            # lint (npm run lint ч ажиллана)
npx tsc --noEmit                         # typecheck
node --test "tests/**/*.test.mjs"        # БҮХ тест (15 файл, 131 тест)
node --test "tests/location/*.test.mjs"  # нэг бүлэг
node --test tests/location/run-time.test.mjs   # нэг файл
npx expo start                           # dev server
npx expo start --web --port 8086         # вэб (screenshot скриптүүд 8086 хүснэ)
npx expo install <pkg>                   # багц нэмэх үед ЗААВАЛ энэ (npm install биш)
```

**`node --test tests` гэж бүү бич — ажиллахгүй.** Node хавтсыг модуль гэж үзээд
`MODULE_NOT_FOUND` алдаа өгнө. Зөвхөн дээрх glob эсвэл файлын зам ажиллана.
`node --test` (аргументгүй, үндсэн хавтаснаас) ч ажиллана, гэхдээ бүх төслийг
шүүнэ — glob хэлбэр илүү тодорхой.

Тестийн нөхцөлүүд:
- Тестүүд `node:sqlite` ашиглана → **Node 22.5 буюу түүнээс дээш**.
- Тестүүд TS эхийг `esbuild`-ээр `process.cwd()`-оос цуглуулна → **заавал төслийн
  үндсэн хавтаснаас** ажиллуул. `cd tests` хийвэл эвдэрнэ.
- Windows дээр glob-ыг **хашилтанд** бич, эс бөгөөс shell буруу задлана.

> Баталгаажуулалтын төлөв (2026-12-17): Windows, Node v24.7.0 дээр glob хэлбэрээр 15 файл,
> 125 тест бүгд давсан. `tests/characters/shared.test.mjs` нь `RUNUB_LAB` орчны хувьсагч
> (Character Lab-ийн зам) шаардана, эс бөгөөс унана.

`package.json`-д `typecheck`, `test` script байхгүй. Нэмэх нь ашигтай, гэхдээ
`package.json` засахын өмнө хэрэглэгчээс зөвшөөрөл ав.

Ажил дууссаны дараа: lint + typecheck + холбогдох тестүүдийг ажиллуул.
**Тайлан 5 мөрөөс хэтрэхгүй + утсан дээр шалгах алхмыг бич.**

## Territory / H3 — одоогийн бодит төлөв
Энэ хэсгийг болгоомжтой унш. H3 нь "байхгүй" биш — **их хэсэг нь хийгдсэн.**
Хийгдсэн зүйлийг дахин бүтээхгүй.

**1. КОДОД ХЭРЭГЖСЭН** (бичигдсэн, нэгж тестээр хамрагдсан — хөндөхгүй):
- `src/territory/cells.ts` — `routeToCells()`. H3 resolution **12** (~9.4 м ирмэг,
  ~307 м²). 2026-12-17-нд 10-аас сольсон; `migrateTerritoryResolution` нь нэг удаа
  бүх completed гүйлтээс нутгийг дахин тооцно (`territory_meta`-д resolution хадгална).
  `MAX_GAP_FILL_CELLS = 40` res 12 дээр ~650 м гэсэн үг. Хоёр цэгийн хоорондох завсрыг `gridPathCells`-ээр нөхнө,
  `MAX_GAP_FILL_CELLS = 40`-оос хол үсрэлтийг GPS алдаа гэж үзэж нөхөхгүй.
  Pentagon/icosahedron ирмэгийн онцгой тохиолдлыг барьсан.
- `src/territory/territory-storage-core.ts` — SQLite хүснэгтүүд
  `territory_cells_local`, `territory_run_captures`. Additive migration
  (байхгүй бол л үүсгэнэ). Нэг гүйлтийг хоёр удаа тоолохоос хамгаалсан.
- `src/territory/text-decoder-polyfill.ts` — h3-js ачаалагдахаас **өмнө**
  ажиллах ёстой (Hermes). Дарааллыг бүү сольж.
- `src/territory/map-territory-payload.ts` — газрын зураг руу илгээх
  `nudel.territory` v1 гэрээ (`cells`, `fresh`). Зөвхөн гэрээ — зурах тал нь энд биш.
- **GPS → territory холболтын код бичигдсэн:** `src/hooks/use-run-recording.ts` нь
  гүйлт хадгалагдсаны дараа `captureStoredRunTerritory(id)` дуудна. Territory
  тоолох алдаа нь гүйлтийн хадгалалтаас тусдаа баригддаг. Хуучин гүйлтүүдэд
  `getStoredRunTerritory` ашиглана.
- Нэгж тестүүд: `tests/territory/territory.test.mjs`,
  `tests/territory/hermes-text-decoder.test.mjs`.

**2. АЖИЛЛАХ ҮЕИЙН ТӨЛӨВ БҮРЭН БАТАЛГААЖААГҮЙ**
Доорхыг "ажиллаж байна" гэж бүү хэл. Код бий, гэхдээ бодит нөхцөлд
шалгасан баримт алга:
- **Бодит утсан дээр бодит гүйлт хийхэд territory үнэхээр бүртгэгдэх эсэх.**
  Нэгж тестүүд `node:sqlite`-ийн хуурамч холболт ашигладаг, төхөөрөмж дээрх
  `expo-sqlite` биш. Тест давсан нь утсан дээр ажиллана гэсэн үг биш.
- **Газрын зураг дээр territory зурагддаг эсэх.** Гэрээ энд бэлэн, харин
  хүлээн авах тал нь `NUDEL-map` репод — энэ хавтаснаас шалгах боломжгүй.
- Hermes дээр h3-js-ийн бүрэн зан төлөв. Зөвхөн text-decoder polyfill тестлэгдсэн.
- Бодит GPS-ийн нарийвчлалын хэлбэлзэл нүдний бүртгэлд хэрхэн нөлөөлөх.

Эдгээрийн алийг нь ч шалгасан бол энэ жагсаалтыг шинэчилж, юу яаж
шалгасныг бич.

**3. ХЭРЭГЖЭЭГҮЙ:**
- Серверийн талын эзэмшил, бусад тоглогчтой өрсөлдөх, газар булаах.
  Бүх хүснэгт `_local` — энэ төхөөрөмж дээрх өгөгдөл.
- Хэрэглэгчийн данс (нэвтрэх дэлгэц), XP, Group/Chat.
- Supabase: зөвхөн нэргүй (anonymous) нэвтрэлт + дууссан гүйлтийг `activities` руу
  нэг чиглэлд sync (`src/sync/`, `runs.synced_at`). Утсан дээр шалгаагүй.
  profiles, rankings холбогдоогүй.
- Газрын зураг дээр бусдын нүд: `src/territory/remote-cells.ts` (+ `-source.ts`) нь
  `nudel.viewport`-оор `get_cells_in_bbox` rpc дуудаж, локал нүдтэй нэгтгэн
  `nudel.territory`-ийн `others`-оор илгээнэ (2026-12-18). Утсан дээр шалгаагүй.

`README.md` хуучирсан: тэнд "GPS recording, H3 capture хийгдээгүй" гэж бичсэн нь
одоо **худал**. README-г баримт болгон бүү ашигла.

## Дизайны токен — ганц эх сурвалж
**Шинэ код бүр зөвхөн `src/theme/tokens.ts`-ийг ашиглана.**

Одоо гурван систем зэрэг оршиж байна. Энэ нь түүхэн үлдэгдэл:

| Файл | Статус |
| --- | --- |
| `src/theme/tokens.ts` | **Жинхэнэ нь.** Бүх шинэ код эндээс авна. |
| `src/theme/game.ts` | Хуучин. Өөр палитртай. Өргөтгөхгүй, шинэ кодод ашиглахгүй. |
| `src/constants/theme.ts` | Expo загвараас үлдсэн. Өргөтгөхгүй. |

`tokens.ts`-ээс:
- Өнгө `palette`: ink #101A2A, midnight #0B1220, pearl #F8FAFA, mist #EAF5F4,
  mint #70E4C4, cyan #4CDCF4, violet #AA9AF0, coral #F6BF9F, gold #F5CB74
- Зай `space`: xs 4, sm 8, md 16, lg 24, xl 32, xxl 48
- Радиус `radii`: sm 12, md 20, lg 28, pill 999
- Хөдөлгөөн `motion`: press 110, reveal 260, select 180
- Layout: maxWidth 620, gutter 22, dockHeight 56, **touchTarget 48**
- Typography: hero 48/49/-2.6, title 26/30/-1, number 68/76/-4

**Шинэ өнгө, шинэ зайн утга нэмэхгүй.** Хэрэгтэй бол эхлээд санал болго.

### Бөөнөөр нүүлгэхийг хориглоно
`game.ts` эсвэл `constants/theme.ts` ашиглаж байгаа **одоо байгаа дэлгэцүүдийг
`tokens.ts` руу бөөнөөр шилжүүлэх, refactor хийхийг хориглоно.** Хэрэглэгч
нэр заан зөвшөөрөл өгөх ёстой.

Үүнд дараах бүгд багтана: олон файлыг нэг дор засах, import-уудыг бөөнөөр
солих, "цэгцлэх"/"нэгтгэх"/"уялдуулах" зорилготой өөрчлөлт, өөр ажлын
дайвар болгон хийсэн токен солилт.

Зөвшөөрөгдөх цорын ганц тохиолдол: таны аль хэдийн засаж байгаа **яг тэр мөрүүд**.
Ийм үед юу солигдсоныг тайландаа бич.

Токенуудыг нэгтгэх нь тусдаа, төлөвлөсөн даалгавар. Өөрийн санаачилгаар
бүү эхлүүл.

## Дизайн
- Luxury / premium × futuristic × playful 3D. Цэвэрхэн, хэт neon биш, хэт тоглоом
  шиг биш.
- Strava шиг ойлгомжтой: нэг дэлгэцэд нэг гол үйлдэл.
- Газрын зураг давамгайлсан хэвээр. Дүр, газар эзэмшлийн тэмдэглэгээ зураглалыг
  халхлахгүй.
- Зайлсхийх: шаардлагагүй gradient, хэт их glassmorphism, хэт дугуй карт,
  санамсаргүй neon өнгө, чихмэл dashboard, хүүхдийн тоглоом шиг гоёл.
- Touch target ≥ 48px. Dark болон light горим хоёулаа шалгагдана.
- Эхний боломжит хувилбараар бүү сэтгэл хангал. Шатлал, зай, эгнээ, контраст,
  тууштай байдлыг дүгнэ.

## Хөндөхгүй зүйлс (шалтгаангүйгээр)
- **WebView bridge ба readiness handshake:** `src/components/world/world-map.tsx`
  (`nudel.location.ready`, `nudel.location`, `nudel.route` мессежүүд).
- **SQLite schema:** `src/location/run-storage-core.ts` (`runs`, `route_points`).
  Өөрчлөх бол эхлээд санал болго.
- **GPS filter logic** — хуулбарлаж давхар үүсгэхгүй. `foreground-location.ts`,
  `route-recording.ts`-д нэгтгэ.
- **H3 territory logic:** `src/territory/` бүхэлдээ (дээрх хэсгийг үз).
- **Character asset, animation:** `assets/characters`, `packages/runub-characters`.
- `app.json`-д plugin-ийг шалгалгүй давхар нэмэхгүй.
- Хэрэглэгч хүсээгүй шинэ дэлгэц, tab, том redesign нэмэхгүй.
- Ажиллаж байгаа component-ийг шаардлагагүйгээр дахин бичихгүй. Функц устгахгүй.

Эдгээрийг өөрчлөх шаардлагатай бол: эхлээд хамаарлыг нь шалга, дараа нь санал болго.

## Гол файлууд
- Газрын зургийн дэлгэц: `src/app/index.tsx`
- Гүйлтийн дэлгэц: `src/app/run.tsx`, `src/components/run/run-instrument.tsx`
- Гүйлт бичих logic: `src/hooks/use-run-recording.ts`
- Background GPS: `src/location/background-location-task.ts` (`_layout.tsx`-д import хийгдсэн)
- SQLite: `src/location/run-storage.ts`, `run-storage-core.ts`
- Territory: `src/territory/cells.ts`, `territory-storage-core.ts`
- Дүрийн viewer: `src/components/runner/runner-viewer.tsx`
- Навигаци: `src/components/navigation/runub-tabs.tsx`
- Өнгө, font: `src/theme/tokens.ts` (Space Grotesk; midnight, pearl, mint, gold)

## Ажиллах арга
Даалгавар хэрэгжүүлэхийн өмнө:
1. Одоо байгаа хэрэгжилтийг ойлго.
2. Зөвхөн хамааралтай файлыг унш. `node_modules`, `dist`, `.validation`,
   `assets/characters/*.json`-ийг шаардлагагүй бол уншихгүй.
3. Хадгалагдах ёстой функцыг тодорхойл.
4. Санал болгож буй өөрчлөлтөө тайлбарла.
5. Дизайны өөрчлөлт, техникийн өөрчлөлтийг тусад нь ялга.
6. Жижиг, хяналттай үе шатаар хэрэгжүүл. Өөрчлөлтийг аль болох бага байлга.
7. Lint, typecheck, холбогдох тестийг ажиллуул.
8. Юу өөрчлөгдсөн, юу дуусаагүйг яг таг тайлагна.

Хэрэглэгч "зөвхөн оношил" гэвэл код өөрчлөхгүй.
**Зөвшөөрөлгүйгээр push, merge, deploy хийхгүй, файл устгахгүй.**

## Асуулт асуух эсэх
- **Хэрэглэгч ярианд байгаа үед:** тодорхойгүй, эрсдэлтэй зүйл гарвал таамаглахын
  оронд **нэг** чухал асуулт асуу. Жижиг зүйлийг өөрөө шийдээд тайланд бич.
- **Хяналтгүй ажиллаж байгаа үед** (шөнийн товлосон ажил, cloud session):
  асуух хүн байхгүй. Хэзээ ч таамаглахгүй. Зогсоо, PR нээхгүй, юунд гацсанаа
  issue эсвэл тайланд бич.
- Буцаах боломжгүй шийдвэрийг аль ч тохиолдолд өөрөө гаргахгүй.

## Нүдээр шалгах (screenshot)
Playwright-ээр вэб хувилбараас зураг авах систем аль хэдийн байна.

**Урьдчилсан нөхцөл:**
```bash
npx expo start --web --port 8086   # скриптүүд 127.0.0.1:8086-г хүлээнэ
```
Playwright нь `C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright`-аас,
Chrome нь `C:/Program Files (x86)/Google/Chrome/Application/chrome.exe`-ээс
ачаалагдана (зам нь скрипт дотор бичигдсэн).

| Скрипт | Команд | Зураг гарах зам |
| --- | --- | --- |
| `audit-game-ui.mjs` | `node scripts/audit-game-ui.mjs [phase]` (default `after`) | `dist/step41/<phase>/` + `report.json` |
| `verify-game-hub.mjs` | `node scripts/verify-game-hub.mjs` | `dist/step41/hub/` + `report.json` |
| `verify-showroom-browser.mjs` | `node scripts/verify-showroom-browser.mjs [--probe\|--resilience]` | `dist/step41/regression/` |
| `check-bottom-nav.cjs` | `node scripts/check-bottom-nav.cjs` | `.expo/nav-refinement/` |
| `verify-character-browser.mjs` | `node scripts/verify-character-browser.mjs <lab> <map>` | `dist/character-step1/` (`portraits/`, `glb/`, `browser-report.json`) |

`verify-character-browser.mjs` өөрөө дотоод сервер асаана — 8086 шаардахгүй.

**Орчны хувьсагчид:** `NUDEL_TEST_URL` (үндсэн хаяг),
`NUDEL_PLAYWRIGHT_MODULE` (playwright-ийн зам),
`RUNUB_CHROME` (Chrome-ийн зам).
Анхаар: `verify-game-hub.mjs`-д хаяг болон playwright-ийн зам нь кодод шууд
бичигдсэн — энэ хувьсагчдыг хүлээж авахгүй.

**Үүгээр шалгагдах:** layout, typography, зай, контраст, dark/light, олон өргөн.
**Үүгээр шалгагдахгүй:** WebView доторх газрын зураг, 3D дүрийн viewer, GPS,
haptics, бодит төхөөрөмжийн гүйцэтгэл ба хүрэлтийн мэдрэмж.

Эдгээрийг зөвхөн бодит утсан дээр шалгана. Зураг аваагүй бол "дизайн шалгагдсан"
гэж бүү хэл.

## Үнэн байдал
- Хийгдээгүй feature-ийг хийгдсэн мэт харуулахгүй, тайлагнахгүй
  (XP, Group/Chat, Supabase, олон тоглогчийн эзэмшил одоогоор байхгүй).
  H3 territory-ийн төлөвийг дээрх тусгай хэсгээс үз — бүрэн байхгүй гэж бүү хэл.
- Ажиллана гэж шалгалгүйгээр хэзээ ч бүү хэл.
- Автомат тест амжилттай = утсан дээр ажиллаж байна гэсэн үг **биш**. Тайланд ялгаж бич.
- Шалтгаан баталгаагүй бол "таамаг" гэж тэмдэглэ.
- Хоосон, ажиллахгүй UI элемент харуулахгүй. Хоосон төлөвийг шударгаар бич.

## Тайлбарлах хэв маяг
Хэрэглэгч програм хангамжийн хөгжүүлэлт сурч байгаа. Техникийн шийдвэрээ энгийн,
ойлгомжтой хэлээр тайлбарла. Шаардлагагүй техникийн нарийн ширийнээр бүү дүүргэ.
