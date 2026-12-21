# Хээтэй Гэрэлт Гудамж (`gerel-gudamj`)

## Энэ юу вэ
Монгол алхан хээтэй 5 гэрлэн нуман хаалга, модон павильон, гудамжны дэнлүү бүхий явган хүний гудамж.

## Загварыг үүсгэх функц
- `createGerelGudamjArch(maxAnisotropy: number) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createGerelGudamjArch } from './src/three/modules/groundModules';
const street = createGerelGudamjArch(renderer.capabilities.getMaxAnisotropy());
scene.add(street.group);
// Заавал бус: street.triggerAction?.(); // баярын өнгөний долгион
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `street.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Гэрлэн долгионтой нуман хаалганууд** | 5 ширхэг алхан хээтэй нуман хаалгаар фазын зөрүүтэй (`sin`) дулаан гэрлийн долгион урсана. | `src/three/modules/groundModules.ts` — мөр 239–249 |
| **Баярын өнгөний шилжилт** | `triggerAction()` дуудахад алтан гэрэл солонгын өнгөөр ээлжлэн хувирч дуу тоглоно. | `src/three/modules/groundModules.ts` — мөр 235–238, 243–247 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **9.0 м өргөн × 5.8 м өндөр × 22.5 м урт** (`promenade = 8.8 × 22.5`, scene байрлал `[-22, 0, -22]`).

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
