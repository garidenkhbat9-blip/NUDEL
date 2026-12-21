# Харь Гаригийн Хөлөг — Гэрлийн Үсрэлт (`alien-ufo`)

## Энэ юу вэ
18 секундийн циклээр тэнгэрээс нисэн ирж скан туяагаа тусган, огторгуйн портал нээн гэрлийн хурдаар үсэрдэг харь гаригийн хөлөг.

## Загварыг үүсгэх функц
- `createAlienUfo(isSoftwareGl: boolean) → SceneModuleInstance (`group: THREE.Group`)`

```ts
import { createAlienUfo } from './src/three/modules/imaginativeModules';
const ufo = createAlienUfo(false);
scene.add(ufo.group);
// Заавал бус: ufo.triggerAction?.(); // шууд портал үсрэлт
// ufo.setPhaseTime?.(6.5); // тодорхой үе шат руу шилжих
```

## Хөдөлгөөнийг юу ажиллуулдаг
Анимацын давталт (`requestAnimationFrame`) дотор `ufo.update(dt, elapsed)` дуудна. `setPhaseTime(sec)`-ээр 18 секундийн циклийн хүссэн үе рүү шилжүүлж болно.

## Хөдөлгөөн, эффект ба shader-ийн жагсаалт
| Нэр | Юу хийдэг | Кодын байрлал |
| --- | --- | --- |
| **ACT 1 — Налан нисэж ирэх** | CatmullRomCurve3 траектороор тэнгэрээс бууж `hoverPos` цэгт хурдаа саан тогтоно. | `src/three/modules/imaginativeModules.ts` — мөр 1369–1415, 1900–1917 |
| **ACT 2 — Хөвөх ба GLSL трактор туяа** | Доод дэлбээнүүд нээгдэж, GLSL `ShaderMaterial` давхар скан туяа болон газар дээрх гэрлэн ул мөр, дээш хөөрөх бөөмс ажиллана. | `src/three/modules/imaginativeModules.ts` — мөр 1546–1675, 1918–1941 |
| **ACT 3 — Портал цэнэглэлт** | Хөлөг дээш чиглэн эргэж, урд талдаа GLSL огторгуйн портал цагираг (`portalDisc`) нээн эргэлдэнэ. | `src/three/modules/imaginativeModules.ts` — мөр 1676–1740, 1942–1976 |
| **ACT 4 — Гэрлийн хурдны үсрэлт** | Хөлөг Лоренцийн агшилт/суналтаар 420 нэгж хол харван, слипстрим хонгил ба цохилтын цагираг үүсгэн алга болно. | `src/three/modules/imaginativeModules.ts` — мөр 1741+, 1977–2120 |
| **Шууд үсрэлт идэвхжүүлэх** | `triggerAction()` дуудахад портал үсрэлт шууд эхэлж дуу тоглоно. | `src/three/modules/imaginativeModules.ts` — мөр 1884–1888 |

## Бодит хэмжээ (ойролцоогоор)
Хөлөг ба туяаны нийт орон зай ойролцоогоор **15 м × 22 м × 15 м** (`hoverPos = [18, 19.5, 4]`, scene `hitTarget`: `15 × 22 × 15`).

## Ашигласан Three.js хувилбар
- `three@0.187.0` (`@types/three@^0.187.0`)

## Хавтас доторх файлууд
Бүх файлын хэлбэр, өнгө, хөдөлгөөнийг огт өөрчлөөгүй бөгөөд харьцангуй `import` замууд нь шууд ажиллахаар байрлуулсан.
- `src/three/modules/imaginativeModules.ts`
- `src/three/materials.ts`
- `src/three/textures.ts`
- `src/three/audio.ts`
- `src/types/modules.ts`

> Анхаар: `imaginativeModules.ts` файлд `createWalkingMecha` болон `createAlienUfo` хамт байдаг тул кодыг өөрчлөхгүйгээр бүтнээр нь оруулсан. Бүх shader (трактор туяа, газрын цагираг, портал, слипстрим) код доторх GLSL хэлээр байна.
