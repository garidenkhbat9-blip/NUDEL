# NUDEL World Studio — Алхам 1: Жинхэнэ газрын зурагтай World Editor

## Зорилго
Studio-ийн World Editor дэлгэц дээр хэрэглэгчийн утсан дээр харж буй NUDEL-ийн 3D Улаанбаатарыг
Cloudflare (nudel-map.pages.dev)-аас татаж харуулна. Админ дараагийн алхмуудад объектоо яг энэ зураг дээр байрлуулна.

## Хамрах хүрээ
- Шинэ төсөл `nudel-world-studio`: Vite + TypeScript вэб апп (NUDEL-map-тай ижил стек).
- Дэлгэц: зүүн цэс, дээд мөр, голд газрын зураг, баруун талд Inspector.
- Газрын зураг: style (`/styles/day.json`, `/styles/night.json`) болон модны өгөгдлийг (`/data/*.geojson`) Cloudflare-аас ачаална.
  NUDEL-ийн 3D барилга, гэрэлтүүлэг, өнгөний кодыг NUDEL repo-гийн `map/src`-ээс хуулна (`src/world/nudel-map/`, эх хувилбарын commit-ийг тэмдэглэнэ).
- Day / Night / Neon горим солих, камерын удирдлага, координатын мэдээлэл.

## Хамрахгүй (дараагийн алхмууд)
- Объект нэмэх, Asset upload, Publish, нэвтрэлт, сервер (Cloudflare Workers/R2/D1).
- Хараахан хийгдээгүй цэсүүд "Удахгүй" гэж тэмдэглэгдэж идэвхгүй байна; Preview/Publish идэвхгүй.

## Анхаарах зүйл
- NUDEL repo (map, mobile)-д ямар ч өөрчлөлт орохгүй.
- CORS: Cloudflare Pages style JSON-д CORS header тавьдаг эсэх тодорхойгүй тул хөгжүүлэлтэд Vite proxy (`/nudel-map/*` → nudel-map.pages.dev) ашиглана.
  Studio-г байрлуулах үед (Cloudflare Pages) ижил proxy-г Pages Function-оор хийнэ — дараагийн алхам.
- Хандалт: web interface guidelines (focus-visible, aria-label, контраст, reduced-motion, color-scheme: dark).
- UI текст монголоор, модулийн нэрс (World Editor, Asset Library …) таны баримтын адил англиар.

## Сонгосон арга
B — Studio MapLibre-ээр газрын зургийг өөрөө ачаална (iframe биш), учир нь объектыг газрын зураг дээр шууд сонгох/чирэх шаардлагатай.
