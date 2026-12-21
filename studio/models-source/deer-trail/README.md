# Богд Ханы Гэрлэн Буга ба Ойн Жим (`deer-trail`)

## Энэ юу вэ
Нарс мод, хөвдөт зүлэг, модон эко-жим дунд алхах, бэлчих, орчноо ажиглах, харайх 4 хөдөлгөөнтэй гэрэлт бугын сүрэг.

## Загварыг үүсгэх функц
- `createGlowingDeerTrail() → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createGlowingDeerTrail } from './src/three/modules/groundModules';
const deerTrail = createGlowingDeerTrail();
scene.add(deerTrail.group);
// Заавал бус: deerTrail.triggerAction?.(); // сүргийг харайлгаж гүйлгэх
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `deerTrail.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **4 төлөвтэй амьд AI хөдөлгөөн** | Буга бүр `walk` (алхах), `graze` (өвс бэлчих), `look` (орчноо ажиглах), `leap` (дэгдэн харайх) төлөв хооронд шилжинэ. | `src/three/modules/groundModules.ts` — мөр 1898–2034 |
| **Сүрэг харайлгах (`triggerAction`)** | Бүх бугыг нэгэн зэрэг `leap` хурдан гүйлтэд оруулж, эврийн гэрлийг (`antlerMat`) тодруулна. | `src/three/modules/groundModules.ts` — мөр 1886–1894, 2035 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **18 м × 6 м × 18 м** (`hitTarget`: `18 × 6 × 18`, төв `[31.5, 2, 34.5]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/groundModules.ts`
- `src/three/modules/supercarFactory.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `groundModules.ts` доторх `kinetic-boulevard` нь `./supercarFactory` импортлодог тул кодыг өөрчлөхгүйгээр `supercarFactory.ts`-ийг хамт оруулсан.
