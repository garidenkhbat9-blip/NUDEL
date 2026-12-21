# Газрын Зургийн Гэрэгэ Тэмдэглэгээ (Map Pin) (`custom-pin`)

## Энэ юу вэ
Хэрэглэгч мап дээр даран байрлуулж болдог гууль болон гэрэлт чулуун гэрэгэ хэлбэрийн 3D маркер.

## Загварыг үүсгэх функц
- `createCustomPinMarker(id: string, position: [number, number, number]) → CustomPinInstance (`{ id, group, update, dispose }`)`

```ts
import { createCustomPinMarker } from './src/three/modules/customPin';
const pin = createCustomPinMarker('pin-1', [0, 0, 0]);
scene.add(pin.group);
// requestAnimationFrame дотор: pin.update(elapsed);
```

## Хөдөлгөөнийг юу ажиллуулдаг
`requestAnimationFrame` давталтад `pin.update(elapsed)` дуудна. Өөр ямар ч туслах файлгүй!

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **Хөвөх гэрэгэ ба gimbal цагираг** | Оройн гэрэлт талст дээш доош хөвж эргэн, гуулин цагираг эсрэг чиглэлд налан эргэлдэнэ. | `src/three/modules/customPin.ts` — мөр 87–92 |
| **Тэлэх газрын долгион** | Суурь дээрх алтан цагираг тасралтгүй тэлэн бүдгэрнэ. | `src/three/modules/customPin.ts` — мөр 94–96 |

## Бодит хэмжээ (ойролцоогоор)
Ойролцоогоор **1.8 м диаметр × 3.4 м өндөр** (суурь `LatheGeometry` радиус `0.88`, орой `y = 2.85–3.35`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/customPin.ts`

> Өөр ямар ч файлаас import хийдэггүй (зөвхөн `three`). Шууд хуулж хэрэглэхэд бэлэн.
