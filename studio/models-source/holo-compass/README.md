# Оддын Луужин ба Морин Хуур (`holo-compass`)

## Энэ юу вэ
Боржин тавцан, луужингийн хуваарьтай толин диск, зөрж эргэдэг 3 астролаб цагираг болон дундаа хөвөх сонгодог сийлбэртэй Морин хуур.

## Загварыг үүсгэх функц
- `createHoloCompassMorinKhuur(maxAnisotropy: number) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createHoloCompassMorinKhuur } from './src/three/modules/skyModules';
const compass = createHoloCompassMorinKhuur(renderer.capabilities.getMaxAnisotropy());
scene.add(compass.group);
// Заавал бус: compass.triggerAction?.(); // эргэлт хурдасгаж хөгжим дуугаргах
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `compass.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Луужингийн диск эргэлт** | Canvas-аар сийлсэн монгол зүг чигтэй диск (`ЗҮҮН`, `ӨМНӨ`, `БАРУУН`, `ХОЙД`) удаан эргэлдэнэ. | `src/three/modules/skyModules.ts` — мөр 1337; `src/three/textures.ts` — `createCompassDialTexture` |
| **3 тэнхлэгийн armillary цагирагууд** | Морин хууртай огтлолцохгүй радиусаар 3 цагираг өөр өөр хурд/чиглэлд эргэлдэнэ. | `src/three/modules/skyModules.ts` — мөр 796–810, 1339–1348 |
| **Хөвж эргэх Морин хуур** | F-нүх, тэвх, хар нүүр, чих болон 3D сийлбэр морин толгойтой хуур зөөлөн хөвж эргэлдэнэ. | `src/three/modules/skyModules.ts` — мөр 812–1318, 1349–1350 |
| **Аялгуу цацруулах (`triggerAction`)** | Бүх цагираг болон хуурны эргэлт хурдасч, цэнхэр гэрэл тодорч, квинт хөгжмийн ая (`playHarmonicPulse`) эгшиглэнэ. | `src/three/modules/skyModules.ts` — мөр 1330–1335, 1351 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **11.3 м диаметр × 9.2 м өндөр** (суурь радиус `5.65`, `hitTarget` радиус `5.5`, scene байрлал `[0, 0, -16]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/skyModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `skyModules.ts` файлд `sky-gers`, `aerial-tram`, `holo-compass` 3 модуль хамт байдаг тул кодыг өөрчлөхгүйгээр бүтнээр нь оруулсан.
