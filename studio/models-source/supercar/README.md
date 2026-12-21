# Суперкар 3D Үйлдвэр (3 загвар) (`supercar`)

## Энэ юу вэ
Clearcoat будагтай, эргэлддэг обуд, тормозны суппорт, LED их гэрэл, стоп гэрэл ба шөнийн зам дээрх гэрлийн тусгалтай бие даасан 3 төрлийн суперкар.

## Загварыг үүсгэх функц
- `createSupercar(options?: SupercarOptions) → SupercarInstance (`{ group, spinWheels, setLightIntensity, wheelRadius }`)`

```ts
import { createSupercar, SUPERCAR_PRESETS } from './src/three/modules/supercarFactory';
const car = createSupercar({
  variant: 'hyper-wedge', // 'hyper-wedge' | 'aero-gt' | 'bugatti-speedster'
  color: '#ff5500',
  accentColor: '#111827',
  caliperColor: '#ff5500',
  scale: 1.0,
  initialLightIntensity: 1.0,
});
scene.add(car.group);
// requestAnimationFrame дотор:
// car.spinWheels(speed * dt);
// car.setLightIntensity(isNight ? 1.0 : 0.0);
```

## Хөдөлгөөнийг юу ажиллуулдаг
Өөрийн `requestAnimationFrame` давталтад `car.group.position`-ийг хөдөлгөөд `car.spinWheels(distanceDelta)` дуудна. Өөр ямар ч туслах файлгүй бүрэн бие даасан модуль!

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Дугуйны нарийн эргэлт** | `spinWheels(distanceDelta)` нь дугуйны радиуст (`0.24 * scale`) хувааж бодит өнцгөөр 4 обудыг эргүүлнэ (тормозны диск ба суппорт хөдөлгөөнгүй). | `src/three/modules/supercarFactory.ts` — мөр 654–694, 814–820 |
| **Өдөр / Шөнө гэрлийн систем** | `setLightIntensity(0..1)` нь урд их гэрэл, DRL, хойд стоп гэрэл ба асфальт дээрх гэрлийн тусгал конусыг удирдана. | `src/three/modules/supercarFactory.ts` — мөр 696–809 |
| **8 бэлэн өнгөний загвар** | `SUPERCAR_PRESETS` дотор 3 төрлийн их биеийн (`hyper-wedge`, `aero-gt`, `bugatti-speedster`) 8 бэлэн өнгө бий. | `src/three/modules/supercarFactory.ts` — мөр 47–112 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **3.18 м урт × 0.85 м өндөр × 1.3 м өргөн** (`scale = 1.0`, дугуй `y = 0` дээр тогтоно, урд тал `+X`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/supercarFactory.ts`

> Өөр ямар ч файлаас import хийдэггүй (зөвхөн `three`). Шууд хуулж хэрэглэхэд хамгийн хялбар загвар.
