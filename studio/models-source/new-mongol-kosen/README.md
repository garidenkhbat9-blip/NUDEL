# Шинэ Монгол Коосэн (NMCT) (`new-mongol-kosen`)

## Энэ юу вэ
Google Maps дээрх бодит Г (L) хэлбэр, баруун хойд дугуй 8 давхар цэнхэр шилэн цамхаг, хонхорхой 6 давхар хүрэн тагт ба туузан цонхтой жигүүртэй сургуулийн барилга.

## Загварыг үүсгэх функц
- `createNewMongolKosen(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createNewMongolKosen } from './src/three/modules/newMongolKosen';
const kosen = createNewMongolKosen(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(kosen.group);
kosen.setAtmosphere?.('day'); // 'night' | 'golden' | 'day'
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `kosen.update(dt, elapsed)` дуудна; `setAtmosphere(mode)` нь цонх, атриум ба үүдний гэрлийг удирдана.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Өдөр / Үдэш / Шөнө цонх ба атриумын гэрэл** | Хойд жигүүр, туузан цонхтой баруун жигүүр, дугуй шилэн ротунда, доод шилэн үүдний гэрэлтүүлэг зөөлөн шилжинэ. | `src/three/modules/newMongolKosen.ts` — мөр 731–771 |
| **Дээврийн цэнхэр гэрэлт нум** | Ротундагийн оройн `roofAccentMat` нуман гэрэл зөөлөн лугшиж, `triggerAction()` дарахад илүү тод асна. | `src/three/modules/newMongolKosen.ts` — мөр 621–629, 773–775 |
| **Гэрэлт хаяг ба босоо сурталчилгаа** | Улаан «ШИНЭ МОНГОЛ» (урд ба хашааны талд), цэнхэр «КООСЭН» хаяг болон босоо самбарыг Canvas-аар үүсгэсэн. | `src/three/modules/newMongolKosen.ts` — мөр 303–372, 561–575, 694–697 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **20.6 м өргөн × 14.5 м өндөр × 23.0 м гүн** (`campusBase = 20.6 × 23.0`, барилга өөрөө `~19.2 × 21.6`, `hitTarget`: `21 × 15.5 × 23.4`, scene байрлал `[40.5, 0, -44.5]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/newMongolKosen.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Бүх цонх, хаяг болон баннер texture нь файл дотор HTML5 Canvas-аар үүснэ (гадаад зураг шаардлагагүй).
