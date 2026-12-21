import { CATEGORY_LABEL, type AssetMeta } from "../world/objects/model";
import { renderObjectThumbnail } from "../world/objects/asset-loader";
import { MODULES, MODULE_PREFIX, type ModuleDef } from "../world/modules/registry";
import { fmt, h, icon } from "./dom";
import { ASSET_DRAG_TYPE } from "./library";

const THUMB_KEY = (id: string) => `studio-module-thumb-v1:${id}`;
const SIZE_KEY = (id: string) => `studio-module-size-v1:${id}`;
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* full or blocked */ } };

/** Built-in NUDEL modules presented as assets (they are code, so they are never uploaded or deleted). */
export function moduleAsset(def: ModuleDef): AssetMeta {
  const size = read(SIZE_KEY(def.id));
  return {
    id: MODULE_PREFIX + def.id,
    name: def.name,
    fileName: "",
    bytes: 0,
    category: def.category,
    triangles: 0,
    size: size ? JSON.parse(size) : [0, 0, 0],
    animations: 0,
    thumbnail: read(THUMB_KEY(def.id)) ?? undefined,
    createdAt: "",
  };
}

export class ModulesTab {
  private readonly list: HTMLElement;
  private readonly place: (asset: AssetMeta) => void;
  private generating = false;

  constructor(list: HTMLElement, place: (asset: AssetMeta) => void) {
    this.list = list;
    this.place = place;
    this.render();
  }

  assets(): AssetMeta[] { return MODULES.map(moduleAsset); }

  /** A placed module reported its real footprint: remember it for the cards and Inspector. */
  rememberSize(assetId: string, size: [number, number, number]): void {
    const id = assetId.slice(MODULE_PREFIX.length);
    if (read(SIZE_KEY(id)) === JSON.stringify(size)) return;
    write(SIZE_KEY(id), JSON.stringify(size));
    this.render();
  }

  render(): void {
    this.list.replaceChildren(...MODULES.map((def) => this.card(def)));
  }

  /** Renders missing previews one at a time, so the editor stays responsive. */
  async generateThumbnails(): Promise<void> {
    if (this.generating) return;
    this.generating = true;
    try {
      for (const def of MODULES) {
        if (read(THUMB_KEY(def.id))) continue;
        await new Promise((r) => ("requestIdleCallback" in window ? requestIdleCallback(() => r(null), { timeout: 500 }) : setTimeout(r, 50)));
        try {
          const runtime = await def.create({ maxAnisotropy: 4, settings: { atmosphere: "golden", preset: 0 } });
          runtime.setAtmosphere?.("golden");
          runtime.setPhaseTime?.(6.5);
          runtime.update(1 / 60, 4);
          const thumb = renderObjectThumbnail(runtime.root, runtime.size);
          write(SIZE_KEY(def.id), JSON.stringify(runtime.size));
          if (thumb) write(THUMB_KEY(def.id), thumb);
          runtime.dispose();
          this.render();
        } catch (error) {
          console.warn(`[Studio] preview for ${def.id} failed`, error);
        }
      }
    } finally {
      this.generating = false;
    }
  }

  private card(def: ModuleDef): HTMLLIElement {
    const asset = moduleAsset(def);
    const [w, hgt, d] = asset.size;
    const card = h("li", { class: "asset-card", attrs: { draggable: "true", "data-id": asset.id } },
      asset.thumbnail
        ? h("img", { class: "asset-thumb", src: asset.thumbnail, alt: "", width: 64, height: 64, attrs: { draggable: "false" } })
        : h("span", { class: "asset-thumb asset-thumb-empty", attrs: { title: "Урьдчилан харах зураг бэлтгэж байна…" } }, icon("cube")),
      h("div", { class: "asset-info" },
        h("p", { class: "asset-name", text: def.name, attrs: { title: def.name } }),
        h("p", { class: "asset-meta", text: `${CATEGORY_LABEL[def.category]}${w ? ` · ${fmt.metres(w)} × ${fmt.metres(hgt)} × ${fmt.metres(d)} м` : ""}` }),
        h("p", { class: "asset-meta asset-desc", text: def.description }),
      ),
      h("button", { class: "btn-small asset-place", type: "button", on: { click: () => this.place(asset) } },
        icon("plus"), h("span", { text: "Газрын зурагт нэмэх" })),
    );
    card.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData(ASSET_DRAG_TYPE, asset.id);
      e.dataTransfer?.setData("text/plain", def.name);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
      card.dataset.dragging = "true";
    });
    card.addEventListener("dragend", () => { delete card.dataset.dragging; });
    return card;
  }
}
