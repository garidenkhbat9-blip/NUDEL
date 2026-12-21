# Зайсан — Огторгуйн Астролаб ба Гэрэлт Хүрхрээ (`zaisan-memorial`)

## Энэ юу вэ
Шатны хоёр талаар буух GLSL гэрэлт хүрхрээтэй, 3 давхар эргэдэг хүрэл астролаб цагираг, хөвөгч плазма гариг ба тэнгэр рүү харвах портал цацраг бүхий обсерватори.

## Загварыг үүсгэх функц
- `createZaisanMemorial(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createZaisanMemorial } from './src/three/modules/landmarkModules';
const zaisan = createZaisanMemorial(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(zaisan.group);
// Заавал бус: zaisan.triggerAction?.(); // портал цацраг харвах
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `zaisan.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Хос GLSL гэрэлт хүрхрээ ба цацарга** | Шатны хоёр талын 3 шатлалт хад руу урсах хөөсөн shader тууз, ёроолын усан сан дээрх долгион цагираг ба 48 уур мананцар бөөм. | `src/three/modules/landmarkModules.ts` — `waterfallMat` (мөр 178–216), `mistPoints` (мөр 282–309), `update` (мөр 586–587, 633–650) |
| **3 давхар Armillary gimbal цагираг** | Хүрэл, цэнхэр, алтан мандала цагирагууд бие биенээсээ зөрж эргэнэ; портал асахад нэг хавтгайд давхцан хурдсана. | `src/three/modules/landmarkModules.ts` — мөр 404–450, 596–626 |
| **GLSL плазма гариг ба цагираг** | Хуйларсан неон-алтан гадаргуутай, Fresnel хүрээтэй гариг дээш доош хөнгөн хөвж эргэлдэнэ. | `src/three/modules/landmarkModules.ts` — `plasmaMat` (мөр 456–490), `update` (мөр 628–631) |
| **Бифрост портал цацраг** | `triggerAction()` дуудахад 34 нэгж өндөр давхар спираль GLSL гэрлэн багана тэнгэр рүү харваж дуу тоглоно. | `src/three/modules/landmarkModules.ts` — `portalBeamMat` (мөр 518–562), `update` (мөр 579–594, 652–655) |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **17 м × 15 м × 18 м** (суурь + толгой + астролаб; портал цацраг асахад өндөр ~42 м, scene байрлал `[-14, 0, 40]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/landmarkModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `landmarkModules.ts` файлд 4 дурсгалт барилга (`Zaisan`, `Sukhbaatar`, `StatePalace`, `BlueSkyTower`) хамт байгаа тул кодыг өөрчлөхгүйгээр бүтэн эх файлаар оруулсан.
