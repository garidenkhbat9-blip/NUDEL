# Сүхбаатарын Хөшөө — Монгол Өвийн Цогцолбор (`sukhbaatar-statue`)

## Энэ юу вэ
3 шатлалт боржин тавцан, цэцгийн мандал, гинжээр холбосон 8 чулуун арслан, Соёмбо ба босоо монгол бичээстэй хадан цохио, хүрэл морьт хөшөө.

## Загварыг үүсгэх функц
- `createSukhbaatarStatue(maxAnisotropy: number) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createSukhbaatarStatue } from './src/three/modules/landmarkModules';
const statue = createSukhbaatarStatue(renderer.capabilities.getMaxAnisotropy());
scene.add(statue.group);
// Заавал бус: statue.triggerAction?.(); // прожектор тодруулах
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `statue.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Прожектор гэрэлтүүлэг** | `triggerAction()` дуудахад хөшөөний `monumentLight` эрчим 26 → 52 хооронд зөөлөн шилжиж дуу тоглоно. | `src/three/modules/landmarkModules.ts` — мөр 1950–1965 |
| **Суурийн гэрэлтүүлгийн амьсгал** | `uplightLampMat.emissiveIntensity` синус долгионоор зөөлөн гялбана. | `src/three/modules/landmarkModules.ts` — мөр 1963–1964 |
| **Процедур хөшөө ба бичээс** | Canvas-аар зурсан Соёмбо, босоо монгол бичиг (`createSukhbaatarSteleMaps`), хүрэл барельеф (`createMonumentReliefMaps`), боржин хад (`createCraggyBoulderGeometry`). | `src/three/modules/landmarkModules.ts` — мөр 754–810, 823–1273; `src/three/textures.ts` — мөр 840–1135 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **10.5 м өргөн × 10.5 м өндөр × 12 м гүн** (`hitTarget`: `10.5 × 10.5 × 12`, цэцгийн мандал `8.8 × 11.0`, scene байрлал `[0, 0, -28]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/landmarkModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `landmarkModules.ts` файлд 4 дурсгалт барилга хамт байгаа тул өөрчлөлтгүйгээр бүтэн эх файлаар оруулсан.
