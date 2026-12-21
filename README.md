# NUDEL

Бодит GPS гүйлтийг 3D газрын зураг, 3D дүр, H3 нутаг эзэмшилтэй холбосон гүйлтийн апп (төгсөлтийн судалгааны prototype).

| Хавтас | Агуулга | Хаана ажилладаг |
| --- | --- | --- |
| [`mobile/`](mobile/) | Expo / React Native апп (гүйлт бичих, H3 нутаг, дүр) | Утас (газрын зургийг WebView-оор ачаална) |
| [`map/`](map/) | MapLibre GL JS 3D газрын зураг, **цорын ганц эх** | https://nudel-map.pages.dev |
| [`studio/`](studio/) | NUDEL World Studio admin (3D хотыг удирдах) | https://nudel-studio.pages.dev |

## Нэг газрын зураг
- Апп `nudel-map.pages.dev`-ийг ачаална.
- Studio газрын зургийн кодыг `map/src`-ээс шууд импортолдог (`@nudel/map/...`), `map/public`-ийн style, модны өгөгдлийг өөрийн сайт дээр хамт гаргадаг. Хуулбар байхгүй.
- Тиймээс `map/`-д өөрчлөлт хийхэд гурвуулаа ижил хот харуулна.

## Deploy автомат
`main` руу push хийхэд `.github/workflows/deploy.yml` ажиллана:
- `map/` өөрчлөгдвөл: build + style/замын тест → `nudel-map.pages.dev`
- `map/` эсвэл `studio/` өөрчлөгдвөл: unit тест + build → `nudel-studio.pages.dev`

GitHub → Settings → Secrets and variables → Actions дээр `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` хэрэгтэй.
GitHub → Actions таб дээр явцыг харна; "Run workflow" товчоор гараар ч ажиллуулж болно.

## Хөгжүүлэлт
`npm install`-ийг хавтас бүрт тусад нь ажиллуулна. VS Code: `NUDEL.code-workspace`-ийг нээнэ.
- `map`: `npm run dev` (5173)
- `studio`: `npm run dev` (map-ийн кодыг `../map`-аас уншина)
- `mobile`: `npx expo start`
