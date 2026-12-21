# Blue Sky × Avengers — Ирээдүйн Шилэн Цамхаг (`blue-sky-tower`)

## Энэ юу вэ
3 шатлалт подиум, хөх шилэн далбаан фасад, нисдэг хөлгийн тавцантай титан нуруу, 3D «A» сүлд ба салхинд найгах 4 гоёлын мод бүхий өндөр цамхаг.

## Загварыг үүсгэх функц
- `createBlueSkyTower(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createBlueSkyTower } from './src/three/modules/landmarkModules';
const tower = createBlueSkyTower(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(tower.group);
// Заавал бус: tower.triggerAction?.(); // Арк-Реактор гэрэл асаах
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `tower.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Аврора шилэн фасад shader** | `curtainGlassMat.onBeforeCompile` дотор `uTime` ба `uAuroraActive` ашиглан шилэн далбаан дээгүүр гэрлийн долгион гүйлгэнэ. | `src/three/modules/landmarkModules.ts` — мөр 3174+, 3836–3842 |
| **Арк-Реактор ба «A» сүлд гэрэл** | `triggerAction()` дуудахад реактор болон сүлдний гэрлийн хүч (`crestLight`, `arcReactorMat`) өсөж дуу тоглоно. | `src/three/modules/landmarkModules.ts` — мөр 3831–3853 |
| **Салхинд найгах 4 мод** | Модны титэмүүд (`treeCanopies`) `sin/cos` долгионоор зөөлөн ганхана. | `src/three/modules/landmarkModules.ts` — мөр 3855–3860 |
| **Агаарын анхааруулах гэрэл** | Нисдэг хөлгийн тавцан ба оройн `emberBeaconMat` лугшин асна. | `src/three/modules/landmarkModules.ts` — мөр 3862–3864 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **22 м өргөн × 36 м өндөр × 16 м гүн** (`hitTarget`: `22 × 36 × 16`, scene байрлал `[34, 0, -22]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/landmarkModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `landmarkModules.ts` файлд 4 дурсгалт барилга хамт байгаа тул өөрчлөлтгүйгээр бүтэн эх файлаар оруулсан. Шилэн цонхны texture нь `src/three/textures.ts` → `createCurtainWallMaps` дотор 5×8 архитекторын хэмжээтэй.
