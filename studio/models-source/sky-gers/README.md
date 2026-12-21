# Тэнгэрийн Эко-Гэрүүд (`sky-gers`)

## Энэ юу вэ
Эсгий дээвэр, үндэсний хээтэй бүслүүр, сийлбэртэй хаалга, дулаан тооно ба хашлага бүхий хөвөгч чулуун арал дээрх 3 монгол гэр.

## Загварыг үүсгэх функц
- `createSkyFloatingGers(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createSkyFloatingGers } from './src/three/modules/skyModules';
const gers = createSkyFloatingGers(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(gers.group);
// Заавал бус: gers.triggerAction?.(); // өндөр дээшлүүлж/буулгах
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `gers.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Агаарт хөвөх ба эргэх** | 3 арал өөр өөр фазаар (`sin`) зөөлөн дээш доош хөвж, аажуухан савлан эргэнэ. | `src/three/modules/skyModules.ts` — мөр 350–355 |
| **Өндөр солих (Altitude Boost)** | `triggerAction()` дуудахад бүх арал +4.2 нэгж дээшилж/бууж, доод repulsor цагираг ба тооны гэрэл тодорно. | `src/three/modules/skyModules.ts` — мөр 339–348 |
| **Гэрэлт тооно ба anti-gravity цагираг** | Тооны дулаан гэрэл (`hearthMat`) ба доод хөх repulsor (`repulsorCyanMat`) амьсгалан гэрэлтэнэ. | `src/three/modules/skyModules.ts` — мөр 346–348 |

## Бодит хэмжээ (ойролцоогоор)
Нэг гэр+арал ойролцоогоор **7.2 м диаметр × 5.2 м өндөр**; нийт 3 арлын бүлэг нь ~11.4–14.2 м өндөрт хөвнө (`hitTarget` радиус `11.5`, төв `[-24, 13, -35]`).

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
