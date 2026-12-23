# NUDEL World Studio

NUDEL-ийн 3D Улаанбаатарыг удирдах веб admin. **World Editor** нь Cloudflare дээрх жинхэнэ NUDEL газрын зургийг
(nudel-map.pages.dev) ачаалж, таны GLB загваруудыг дээр нь байрлуулж засах боломж олгоно.

## World Editor-ийн ашиглалт

1. Зүүн цэсний **Asset Library** → GLB файлаа талбарт чирж эсвэл дарж оруулна (50 МБ хүртэл, Draco/Meshopt шахалт болно).
2. Asset-ийн картыг газрын зураг руу чирэх эсвэл **Газрын зурагт нэмэх** дарна.
3. Объект дээр дарж сонгоно. Чирэх = зөөх, **Shift + чирэх** = өндөр. Inspector-оос өргөрөг, уртраг, өндөр, эргэлт, масштабыг тоогоор оруулна.
4. Товчлол: сум (1 м, Shift 10 м), PgUp/PgDn (өндөр), Q/E (15° эргэлт), Ctrl+D (хуулбар), Delete, Ctrl+Z / Ctrl+Shift+Z, Esc.

Бүх зүйл **таны браузерт** (IndexedDB) Draft болж хадгалагдана — өөр браузер, компьютерт харагдахгүй.
Overview → «Файлд нөөцлөх» бүгдийг нэг файлд татаж, өөр браузерт сэргээнэ.

## Ажиллуулах

```bash
npm install
npm run dev        # http://localhost:5173
```

Хөгжүүлэлтийн үед `/nudel-map/*` хүсэлтийг Vite nudel-map.pages.dev руу дамжуулна (CORS-оос сэргийлнэ).
Өөр deployment-ээс уншуулах бол `.env` файлд `VITE_NUDEL_MAP_ORIGIN=https://...` гэж бичнэ.

## Шалгах

```bash
npm test           # Vitest — цэвэр функцууд
npm run test:e2e   # Playwright — дэлгэц, хандалт, алдааны төлөв
npm run build
```

Playwright тест нь NUDEL repo-гийн `map/public` хавтсыг хажууд нь (`../garidenkhbat9-blip/nudel/map/public`) хүлээнэ.
Өөр газар байвал `NUDEL_MAP_DIR=.../map/public npm run test:e2e`.

## Бүтэц

| Хавтас | Агуулга |
| --- | --- |
| `src/world/nudel-map/` | NUDEL `map/src`-ээс хуулсан барилга, орчны код (commit `e434052`). Шинэчлэх бол дахин хуулна. |
| `src/world/map-view.ts` | MapLibre газрын зургийг үүсгэж, NUDEL-тэй ижил 3D барилга, өнгө, модыг нэмнэ. |
| `src/world/objects/` | Объектын өгөгдөл, Undo, хадгалалт, GLB уншигч, газрын зураг дээр зурах давхарга, сонголт. |
| `src/editor/` | Library самбар, Inspector, газрын зураг дээрх чирэх/гарын үйлдэл, мэдэгдэл. |
| `src/main.ts`, `index.html`, `src/styles/` | World Editor дэлгэц. |
| `docs/` | Дизайн ба төлөвлөгөө. |

## Бусад хуудас

| Хуудас | Юу хийдэг |
| --- | --- |
| Overview | Publish-ийн төлөв, дутуу зүйлс, эвент, **нөөцлөх / сэргээх** (`.nudel` файл). |
| Mission Creator | Газар очих (газрын зураг дээр цэг тавина), зай гүйх, газар эзлэх даалгавар. |
| Event Director | Хугацаатай эвент: км-ийн үржүүлэгч, зорилго, шагнал. Цаг нь Улаанбаатарынх. |
| Environment | Апп-ын газрын зургийн анхны гэрэлтүүлэг, 3D уулс. |
| World Rules | Дүр бүр хэдэн км-т нээгдэх. |

Код нь `src/director/`. Publish нь `map/public/world/` руу `world.json` (объект) болон `content.json`
(дүрэм, даалгавар, эвент, орчин) бичнэ. Газрын зураг `content.json`-оос орчныг,
апп дүрэм, даалгавар, эвентийг уншина (`mobile/src/progress/`).

## Одоохондоо байхгүй

Нэвтрэлт, сервер, Analytics.
