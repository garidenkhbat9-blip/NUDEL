# Шангри-Ла Төв — 3 Цамхагт Цогцолбор (`shangri-la-centre`)

## Энэ юу вэ
Бодит газрын зургийн дагуу C/U хэлбэртэй 3 цамхагт Шангри-Ла цогцолбор (Hotel, Office, The Peak Vue Residences) ба молл подиум.

## Загварыг үүсгэх функц
- `createShangriLaCentre(maxAnisotropy: number, isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createShangriLaCentre } from './src/three/modules/shangriLaCentre';
const shangriLa = createShangriLaCentre(renderer.capabilities.getMaxAnisotropy(), false);
scene.add(shangriLa.group);
shangriLa.setAtmosphere?.('day'); // 'night' | 'golden' | 'day'
// Заавал бус: shangriLa.triggerAction?.(); // баярын гэрэлтүүлэг
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `shangriLa.update(dt, elapsed)` дуудна; `setAtmosphere(mode)` нь өдөр/үдэш/шөнийн цонхны гэрлийг удирдана.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Өдөр / Үдэш / Шөнө цонхны гэрэл** | 3 цамхаг болон дэлгүүрийн нүүр, LED туузуудын гэрэлтүүлгийг `THREE.MathUtils.damp`-аар зөөлөн шилжүүлнэ. | `src/three/modules/shangriLaCentre.ts` — `setAtmosphere` (мөр 1261–1263), `update` (мөр 1268–1336) |
| **Алтан LED туузны лугшилт** | Оффис ба Peak Vue цамхагийн босоо/хэвтээ алтан гэрлэн тууз `sin` долгионоор амьсгална; Gala горимд тодорно. | `src/three/modules/shangriLaCentre.ts` — мөр 1338–1340 |
| **Дээврийн агаарын гэрэл** | Оройн улаан анхааруулах гэрлүүд (`redBeaconMat`) тогтмол анивчина. | `src/three/modules/shangriLaCentre.ts` — мөр 1342 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **27.6 м × 35 м өндөр × 21.8 м** (`campusBase = 27.6 × 21.8`, `Peak Vue = 29 м + подиум 4.66 м`, `rotation.y = -Math.PI/2`, scene байрлал `[-41.5, 0, 42.5]`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/shangriLaCentre.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Бүх фасад болон Шангри-Ла алтан лого нь `shangriLaCentre.ts` дотор HTML5 Canvas-аар процедур үүснэ (гадаад зураг шаардлагагүй). Машин, модгүй цэвэр архитектур загвар.
