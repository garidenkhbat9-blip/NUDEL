# Туулын Дүүжин Гүүр (Golden Gate загвар) (`river-bridge`)

## Энэ юу вэ
Урсдаг Туул гол, байгалийн чулуун эрэг, модод ба Golden Gate загварын улаан-улбар шар дүүжин гүүр.

## Загварыг үүсгэх функц
- `createGlowingRiverBridge(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createGlowingRiverBridge } from './src/three/modules/groundModules';
const bridge = createGlowingRiverBridge(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(bridge.group);
// Заавал бус: bridge.triggerAction?.(); // гүүрний гэрлийн өнгө солих
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `bridge.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Олон октавт урсдаг гол (GLSL)** | `createAnimatedRiverMaterial`-ийн `onBeforeCompile` shader усны долгион, гүехэн/гүн өнгө, эргийн хөөсийг хөдөлгөнө. | `src/three/materials.ts` — мөр 4–119; `src/three/modules/groundModules.ts` — мөр 649–656, 1305 |
| **Тулгуур ба хадны цагаан хөөс (Kelvin wake)** | Гүүрний 4 тулгуур ба голын дундах 5 хадны ард V хэлбэрийн хөөсөн мөр урсана (`wakeMat` GLSL). | `src/three/modules/groundModules.ts` — мөр 722–776, 1306 |
| **Гүүрний гэрэлтүүлэг ба аврора горим** | `triggerAction()` дуудахад портал туяа ба шонгийн гэрэл солонгын өнгөөр ээлжлэн асна. | `src/three/modules/groundModules.ts` — мөр 1300–1315 |
| **Агаарын анхааруулах гэрэл** | 2 цамхагийн оройд улаан агаарын гэрэл лугшина. | `src/three/modules/groundModules.ts` — мөр 955–957, 1316+ |

## Бодит хэмжээ (ойролцоогоор)
Гол нь **114 м урт × ~11.4 м өргөн**; гүүр нь **22.8 м урт × 13.9 м өндөр × 7.2 м өргөн** (төв `[0, 0, 18.5]`, `hitTarget`: `14 × 15 × 28`).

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
