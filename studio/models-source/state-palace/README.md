# Соёлын Төв — Луврын Пирамид ба Урлагийн Музей (`state-palace`)

## Энэ юу вэ
Толин усан сан доторх шилэн пирамид, хос олон шатлалт хөдөлгөөнт усан оргилуур болон цайвар чулуун урлагийн музейн цогцолбор.

## Загварыг үүсгэх функц
- `createStatePalace(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createStatePalace } from './src/three/modules/landmarkModules';
const palace = createStatePalace(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(palace.group);
// Заавал бус: palace.triggerAction?.(); // музейн баярын гэрэл ба оргилуур өндөрсгөх
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `palace.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Усан толь (GLSL долгион)** | `createAnimatedRiverMaterial`-ийн `onBeforeCompile` shader усан сангийн гадаргуугийн нормалыг хөдөлгөнө. | `src/three/materials.ts` — мөр 4–119; `src/three/modules/landmarkModules.ts` — `updateWater(elapsed)` мөр 2854 |
| **Хос олон шатлалт усан оргилуур** | Босоо хөөсөн цацраг (`fountainPlumeMat`), парабол усан нуман хоолой (`fountainArcMat`), гадаргуу дээр тэлэх долгион цагираг (`splashRings`), гравитацитай 216 усан дусал (`dropletGeo`). | `src/three/modules/landmarkModules.ts` — мөр 2227–2410, 2868–2917 |
| **Баярын горим (Gala)** | `triggerAction()` дуудахад оргилуурууд илүү өндөр/хурдан цацарч, музейн дотор ба пирамидын гэрэл тодорно. | `src/three/modules/landmarkModules.ts` — мөр 2849–2898 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **28.4 м өргөн × 12.5 м өндөр × 17.5 м гүн** (`hitTarget`: `28.4 × 12.5 × 17.5`, scene байрлал `[0, 0, -43]`).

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
