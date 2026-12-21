# Хөх Тэнгэрийн Агаарын Трамвай (`aerial-tram`)

## Энэ юу вэ
Y хэлбэрийн ган тулгуурууд, хос татлагын кабель дагуу эргэлдэн явдаг 3 шилэн бүхээгтэй агаарын трамвайны систем.

## Загварыг үүсгэх функц
- `createAerialSkyTram(isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createAerialSkyTram } from './src/three/modules/skyModules';
const tram = createAerialSkyTram(false);
scene.add(tram.group);
// Кабин дотроос харах:
// tram.getRideTransform?.(camPos, camTarget);
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `tram.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Битүү зам дагуу явах 3 кабин** | `CatmullRomCurve3` зам дээр 120° зайтайгаар 3 шилэн кабин зэрэгцэн хөдөлж, чиглэлийнхээ дагуу `quaternion.slerp`-ээр эргэнэ. | `src/three/modules/skyModules.ts` — мөр 371–380, 540–556 |
| **Кабин доторх камер (`getRideTransform`)** | 0-р кабины байрлал болон урагш харах цэгийг буцааснаар анхны биеийн өнцгөөс хотыг агаараас харж болно. | `src/three/modules/skyModules.ts` — мөр 531–539 |

## Бодит хэмжээ (ойролцоогоор)
Нийт трасс ~**42 м × 48 м**, өндөр ~**10.2–12.8 м**; нэг кабин ойролцоогоор **3.4 м урт × 2.3 м өндөр**.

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
