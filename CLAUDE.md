# NUDEL-mobile

@AGENTS.md

## Төсөл
NUDEL бол бодит GPS гүйлтийг 3D газрын зураг, 3D дүр, H3 газар эзэмшилтэй холбосон гүйлтийн апп (төгсөлтийн судалгааны prototype).
Энэ хавтас: Expo / React Native апп. Газрын зураг нь тусдаа `NUDEL-map` (MapLibre, https://nudel-map.pages.dev) бөгөөд WebView-оор ачаалагдана.

## Хэл
- Хэрэглэгчтэй монголоор харилц. Тайлан товч, ойлгомжтой байна.
- Апп-ын бүх UI текст монголоор. Run дэлгэцийн текст `src/constants/run-copy.ts`-д байна.

## Ажиллах дүрэм
- Асуулт асуулгүй, хамгийн зөв шийдвэрийг өөрөө гарга. Зөвхөн буцаах боломжгүй шийдвэр дээр асуу.
- `node_modules`, `dist`, `.validation`, `assets/characters/*.json`-ийг шаардлагагүй бол уншихгүй.
- Зөвхөн даалгаварт хамааралтай файлыг унш, өөрчлөлтийг аль болох бага байлга.
- Хэрэглэгч "зөвхөн оношил" гэвэл код өөрчлөхгүй.
- Ажил дууссаны дараа: `npx expo lint`, `npx tsc --noEmit`, `tests/location` тестүүд. Тайлан 5 мөрөөс хэтрэхгүй + утсан дээр шалгах алхам.

## Хөндөхгүй зүйлс (шалтгаангүйгээр)
- WebView bridge болон readiness handshake: `src/components/world/world-map.tsx` (`nudel.location.ready`, `nudel.location`, `nudel.route` мессежүүд).
- SQLite schema: `src/location/run-storage-core.ts` (`runs`, `route_points`). Өөрчлөх бол эхлээд санал болго.
- GPS filter logic-ийг хуулбарлаж давхар үүсгэхгүй: `foreground-location.ts`, `route-recording.ts`-д нэгтгэ.
- `app.json`-д plugin-ийг шалгалгүй давхар нэмэхгүй.
- Character asset, animation (`assets/characters`, `packages/runub-characters`).
- Хэрэглэгч хүсээгүй шинэ дэлгэц, tab, том redesign нэмэхгүй.

## Гол файлууд
- Газрын зургийн дэлгэц: `src/app/index.tsx`
- Гүйлтийн дэлгэц: `src/app/run.tsx`, `src/components/run/run-instrument.tsx`
- Гүйлт бичих logic: `src/hooks/use-run-recording.ts`
- Background GPS: `src/location/background-location-task.ts` (`_layout.tsx`-д import хийгдсэн)
- SQLite: `src/location/run-storage.ts`, `run-storage-core.ts`
- Өнгө, font: `src/theme/tokens.ts` (Space Grotesk; midnight, pearl, mint, gold)

## Дизайн
- Luxury × futuristic × playful 3D. Цэвэрхэн, хэт neon биш, хэт тоглоом шиг биш.
- Strava шиг ойлгомжтой: нэг дэлгэцэд нэг гол үйлдэл.
- Шинэ өнгө нэмэхгүй, `tokens.ts`-ийг ашигла. Touch target ≥ 48px.

## Үнэн байдал
- Хийгдээгүй feature-ийг хийгдсэн мэт харуулахгүй, тайлагнахгүй (H3, XP, Group/Chat, Supabase одоогоор байхгүй).
- Автомат тест амжилттай = утсан дээр ажиллаж байна гэсэн үг биш. Тайланд ялгаж бич.
- Шалтгаан баталгаагүй бол "таамаг" гэж тэмдэглэ.
