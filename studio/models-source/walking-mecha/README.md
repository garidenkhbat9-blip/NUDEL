# Төмөр Баатар — Алхагч Аварга Робот (`walking-mecha`)

## Энэ юу вэ
Монгол дуулга, арын далавч-тогтворжуулагч, BAM/Aegis бамбай ба плазма илдтэй, газарт хөлөө түгжин алхдаг 2-Bone Analytical IK аварга робот.

## Загварыг үүсгэх функц
- `createWalkingMecha(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createWalkingMecha } from './src/three/modules/imaginativeModules';
const mecha = createWalkingMecha(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(mecha.group);
// Заавал бус: mecha.setMechaSpeed?.(1.5); mecha.triggerAction?.();
```

## Хөдөлгөөнийг юу ажиллуулдаг
Анимацын давталт (`requestAnimationFrame`) дотор `mecha.update(dt, elapsed)` дуудаж ажиллуулна (`dt` — секундийн алхам, `elapsed` — нийт өнгөрсөн хугацаа).

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **2-Bone Analytical IK алхалт** | Тулгуур хөлийг газарт түгжиж (гулсахгүй), нөгөө хөлийг нуман траектороор өргөн алхуулна. | `src/three/modules/imaginativeModules.ts` — `solveLegIK` (мөр 1050–1096), `update` (мөр 1121–1229) |
| **Гидравлик поршенууд** | Хөдөлж буй хөлийн өнцөгт тохируулан `lookAt`-ээр дээд/доод поршенийг дагуулж чиглүүлнэ. | `src/three/modules/imaginativeModules.ts` — мөр 1231–1238 |
| **Хөл тутмын сүүдэр ба тоосны мананцар** | Хөл газар буух бүрт сүүдрийг хөлийн доор наалдуулж, `spawnFootImpactDust`-ээр тоос цацна. | `src/three/modules/imaginativeModules.ts` — мөр 1014–1033, 1167–1173, 1240–1252, 1328+ |
| **Цээжний реактор турбин ба сканер гэрэл** | Турбин ир эргэлдэж, толгой хоёр тийш эргэж орчин скан хийнэ; реакторын гэрэл амьсгална. | `src/three/modules/imaginativeModules.ts` — мөр 1312–1326 |
| **Хүчит дэвсэлт (Overdrive)** | `triggerAction()` дуудахад робот сууж илдээ өргөн далавчаа дэлгэж, плазма гэрэл хүчтэй асаж дуу (`soundFX.playMechaStomp`) тоглоно. | `src/three/modules/imaginativeModules.ts` — мөр 1116–1120, 1175–1185, 1273–1310 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **9.5 м өргөн × 19.2 м өндөр × 8.5 м гүн** (scene `hitTarget`: `9.5 × 20 × 8.5` нэгж, эргүүлэх зам `patrolCurve` нь ~16 м диаметр).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/imaginativeModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `imaginativeModules.ts` файлд `createWalkingMecha` болон `createAlienUfo` хамт байдаг тул кодыг өөрчлөхгүйгээр бүтнээр нь оруулсан. Бүх металл/хуягны texture нь `src/three/textures.ts` дотор Canvas-аар үүснэ (гадаад зураг шаардлагагүй).
