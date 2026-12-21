# Энхтайвны Кинетик Зам ба Суперкарууд (`kinetic-boulevard`)

## Энэ юу вэ
4 эгнээ авто зам, дугуйн зам, гудамжны гэрэл ба шөнийн гэрлэн тусгалтай 8 ширхэг өнгөлөг суперкар.

## Загварыг үүсгэх функц
- `createKineticBoulevard(isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createKineticBoulevard } from './src/three/modules/groundModules';
const boulevard = createKineticBoulevard(false);
scene.add(boulevard.group);
boulevard.setAtmosphere?.('night'); // 'night' | 'golden' | 'day'
boulevard.setTrafficSpeed?.(1.5);
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `boulevard.update(dt, elapsed)` дуудна.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Аюулгүй зай барих хөдөлгөөн** | 4 эгнээнд 8 суперкар мөргөлдөхгүйгээр (`MIN_CAR_GAP = 10.5`) хурдаа зохицуулан эргэлдэж, дугуйнуудаа эргүүлнэ. | `src/three/modules/groundModules.ts` — мөр 348–425, 488–522 |
| **Шөнийн их гэрэл ба замын гэрэл** | `setAtmosphere` горимоор бүх суперкарын урд их гэрэл, DRL, стоп гэрэл ба замын тусгал гөлгөр шилжинэ. | `src/three/modules/groundModules.ts` — мөр 469–471, 480–486 |
| **Дугуйчдын урсгал ба эгнээний долгион** | Тусад нь ялгасан дугуйн зам дээр 4 дугуйчин хөдөлж, замын тасархай гэрэл лугшина. | `src/three/modules/groundModules.ts` — мөр 427–455, 524–531 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **84 м урт × 3.8 м өндөр × 13.5 м өргөн** (`hitTarget`: `76 × 4 × 13.5`, scene байрлал `[0, 0, -6]`).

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

> Бүх 3 суперкар загварыг (`hyper-wedge`, `aero-gt`, `bugatti-speedster`) `supercar/` хавтаснаас дангаар нь ч авч ашиглаж болно.
