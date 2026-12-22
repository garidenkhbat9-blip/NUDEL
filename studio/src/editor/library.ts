import { describeSchedule } from "../world/objects/schedule";
import { CATEGORIES, CATEGORY_LABEL, checkModelFile, displayName, weightWarnings, type AssetMeta, type Category } from "../world/objects/model";
import { explainLoadError, parseModel, renderThumbnail, sha256, type ModelCache } from "../world/objects/asset-loader";
import type { EditorState } from "../world/objects/editor-state";
import type { WorldStorage } from "../world/objects/storage";
import { fmt, h, icon } from "./dom";
import { confirmDialog, type Toasts } from "./feedback";

export const ASSET_DRAG_TYPE = "application/x-nudel-asset";

interface LibraryDeps {
  storage: WorldStorage;
  cache: ModelCache;
  state: EditorState;
  toasts: Toasts;
  dialog: HTMLDialogElement;
  /** Places an asset at the centre of the current view. */
  placeAtCenter: (asset: AssetMeta) => void;
  /** Assets that are not uploaded files (built-in modules). */
  builtIn: () => AssetMeta[];
  onTab?: (tab: LibraryTab) => void;
}

export type LibraryTab = "assets" | "modules" | "objects";
const TABS: LibraryTab[] = ["assets", "modules", "objects"];

/** The Library panel: uploading assets, browsing them and the list of placed objects. */
export class Library {
  assets: AssetMeta[] = [];
  private readonly deps: LibraryDeps;
  private readonly $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  constructor(deps: LibraryDeps) {
    this.deps = deps;
    this.setupTabs();
    this.setupUpload();
    this.$<HTMLInputElement>("asset-search").addEventListener("input", () => this.renderAssets());
    this.$<HTMLSelectElement>("asset-filter").addEventListener("change", () => this.renderAssets());
    deps.state.onChange((reason) => { if (reason !== "preview") this.renderObjects(); });
  }

  async load(): Promise<void> {
    this.assets = await this.deps.storage.listAssets();
    this.renderAssets();
    this.renderObjects();
  }

  asset(id: string): AssetMeta | undefined {
    return this.assets.find((a) => a.id === id) ?? this.deps.builtIn().find((a) => a.id === id);
  }

  showTab(tab: LibraryTab): void {
    this.deps.onTab?.(tab);
    for (const name of TABS) {
      const on = name === tab;
      const button = this.$(`tab-${name}`);
      button.setAttribute("aria-selected", String(on));
      button.tabIndex = on ? 0 : -1;
      this.$(`panel-${name}`).hidden = !on;
    }
  }

  private setupTabs(): void {
    const tabs = TABS;
    tabs.forEach((name, i) => {
      const tab = this.$(`tab-${name}`);
      tab.addEventListener("click", () => this.showTab(name));
      tab.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        this.showTab(next);
        this.$(`tab-${next}`).focus();
      });
    });
  }

  private setupUpload(): void {
    const input = this.$<HTMLInputElement>("file-input");
    const zone = this.$("dropzone");
    input.addEventListener("change", () => {
      if (input.files?.length) void this.upload([...input.files]);
      input.value = "";
    });
    zone.addEventListener("dragover", (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      zone.dataset.over = "true";
    });
    zone.addEventListener("dragleave", () => { delete zone.dataset.over; });
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      delete zone.dataset.over;
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) void this.upload(files);
    });
  }

  async upload(files: File[]): Promise<void> {
    const status = this.$("upload-status");
    for (const [i, file] of files.entries()) {
      status.textContent = files.length > 1 ? `Уншиж байна… (${i + 1}/${files.length}) ${file.name}` : `Уншиж байна… ${file.name}`;
      const check = checkModelFile(file.name, file.size);
      if (!check.ok) { this.deps.toasts.show(check.error, { tone: "error", ms: 9000 }); continue; }
      try {
        const id = await sha256(file);
        const existing = this.asset(id);
        if (existing) { this.deps.toasts.show(`«${existing.name}» аль хэдийн Library-д байна.`); continue; }
        let model;
        try { model = await parseModel(file); }
        catch (error) {
          console.error("[Studio] model parse failed", error);
          this.deps.toasts.show(`«${file.name}»: ${explainLoadError(error)}`, { tone: "error", ms: 10000 });
          continue;
        }
        const filter = this.$<HTMLSelectElement>("asset-filter").value as Category | "all";
        const meta: AssetMeta = {
          id,
          name: displayName(file.name),
          fileName: file.name,
          bytes: file.size,
          category: filter === "all" ? "special" : filter,
          triangles: model.triangles,
          size: model.size,
          animations: model.animations,
          thumbnail: renderThumbnail(model),
          createdAt: new Date().toISOString(),
        };
        await this.deps.storage.putAsset(meta, file);
        this.deps.cache.set(id, model);
        this.assets = [meta, ...this.assets];
        this.renderAssets();
        this.deps.toasts.show(`«${meta.name}» нэмэгдлээ. Газрын зураг руу чирж байрлуулна уу.`);
      } catch (error) {
        console.error("[Studio] upload failed", error);
        this.deps.toasts.show(`«${file.name}»-г хадгалж чадсангүй. Браузерын санах ой дүүрсэн байж магадгүй — хэрэггүй asset устгаад дахин оролдоно уу.`, { tone: "error", ms: 10000 });
      }
    }
    status.textContent = "";
  }

  private async setCategory(asset: AssetMeta, category: Category): Promise<void> {
    const next = { ...asset, category };
    this.assets = this.assets.map((a) => (a.id === asset.id ? next : a));
    await this.deps.storage.updateAsset(next);
    this.renderAssets();
  }

  private async remove(asset: AssetMeta): Promise<void> {
    const placed = this.deps.state.objects.filter((o) => o.assetId === asset.id).length;
    const ok = await confirmDialog(this.deps.dialog, {
      title: `«${asset.name}»-г устгах уу?`,
      body: placed
        ? `Газрын зураг дээрх ${placed} объект мөн устна. Энэ үйлдлийг буцаах боломжгүй.`
        : "Файл Studio-оос бүрмөсөн устна. Энэ үйлдлийг буцаах боломжгүй.",
      confirm: "Устгах",
    });
    if (!ok) return;
    this.deps.state.removeAsset(asset.id);
    await this.deps.storage.deleteAsset(asset.id);
    this.deps.cache.forget(asset.id);
    this.assets = this.assets.filter((a) => a.id !== asset.id);
    this.renderAssets();
    this.deps.toasts.show(`«${asset.name}» устгагдлаа.`);
  }

  renderAssets(): void {
    const query = this.$<HTMLInputElement>("asset-search").value.trim().toLowerCase();
    const filter = this.$<HTMLSelectElement>("asset-filter").value;
    const shown = this.assets.filter((a) =>
      (filter === "all" || a.category === filter) && (!query || a.name.toLowerCase().includes(query)));
    this.$("asset-count").textContent = String(this.assets.length);
    const empty = this.$("asset-empty");
    empty.hidden = shown.length > 0;
    empty.textContent = this.assets.length
      ? "Хайлтад тохирох asset алга."
      : "Asset алга. Өөрийн хийсэн GLB загвараа дээрх талбарт чирж оруулна уу.";
    this.$("asset-list").replaceChildren(...shown.map((a) => this.assetCard(a)));
  }

  private assetCard(asset: AssetMeta): HTMLLIElement {
    const warnings = weightWarnings(asset);
    const [w, hgt, d] = asset.size;
    const categoryId = `cat-${asset.id.slice(0, 12)}`;
    const card = h("li", { class: "asset-card", attrs: { draggable: "true", "data-id": asset.id } },
      asset.thumbnail
        ? h("img", { class: "asset-thumb", src: asset.thumbnail, alt: "", width: 64, height: 64, attrs: { draggable: "false" } })
        : h("span", { class: "asset-thumb asset-thumb-empty" }, icon("cube")),
      h("div", { class: "asset-info" },
        h("p", { class: "asset-name", text: asset.name, attrs: { title: asset.fileName } }),
        h("p", { class: "asset-meta", text: `${fmt.mb(asset.bytes)} · ${fmt.count(asset.triangles)} гурвалжин` }),
        h("p", { class: "asset-meta", text: `${fmt.metres(w)} × ${fmt.metres(hgt)} × ${fmt.metres(d)} м${asset.animations ? ` · ${asset.animations} animation` : ""}` }),
        ...warnings.map((text) => h("p", { class: "asset-warn" }, icon("warn"), text)),
      ),
      h("div", { class: "asset-actions" },
        h("label", { class: "visually-hidden", text: `«${asset.name}»-ийн ангилал`, attrs: { for: categoryId } }),
        h("select", {
          class: "select-small", id: categoryId, attrs: { name: "category" },
          on: { change: (e) => void this.setCategory(asset, (e.target as HTMLSelectElement).value as Category) },
        }, ...CATEGORIES.map((c) => h("option", { value: c, text: CATEGORY_LABEL[c], selected: c === asset.category }))),
        h("button", {
          class: "icon-btn icon-btn-small danger", type: "button", attrs: { "aria-label": `«${asset.name}» asset устгах`, title: "Asset устгах" },
          on: { click: () => void this.remove(asset) },
        }, icon("trash")),
      ),
      h("button", {
        class: "btn-small asset-place", type: "button",
        on: { click: () => this.deps.placeAtCenter(asset) },
      }, icon("plus"), h("span", { text: "Газрын зурагт нэмэх" })),
    );
    card.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData(ASSET_DRAG_TYPE, asset.id);
      e.dataTransfer?.setData("text/plain", asset.name);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
      card.dataset.dragging = "true";
    });
    card.addEventListener("dragend", () => { delete card.dataset.dragging; });
    return card;
  }

  renderObjects(): void {
    const { state } = this.deps;
    this.$("object-count").textContent = String(state.objects.length);
    this.$("object-empty").hidden = state.objects.length > 0;
    this.$("object-list").replaceChildren(...state.objects.map((o) => {
      const asset = this.asset(o.assetId);
      return h("li", {},
        h("button", {
          class: "object-row", type: "button",
          attrs: { "aria-current": o.id === state.selectedId ? "true" : undefined },
          on: { click: () => state.select(o.id) },
        },
        asset?.thumbnail
          ? h("img", { class: "object-thumb", src: asset.thumbnail, alt: "", width: 32, height: 32 })
          : h("span", { class: "object-thumb" }, icon("cube")),
        h("span", { class: "object-name", text: o.name }),
        !o.visible && h("span", { class: "object-hidden", attrs: { title: "Нуусан" } }, icon("eyeOff"), h("span", { class: "visually-hidden", text: "Нуусан" })),
        o.locked && h("span", { class: "object-hidden", attrs: { title: "Түгжээтэй" } }, icon("lock"), h("span", { class: "visually-hidden", text: "Түгжээтэй" })),
        o.schedule && h("span", { class: "object-hidden", attrs: { title: describeSchedule(o.schedule) } }, icon("clock"), h("span", { class: "visually-hidden", text: describeSchedule(o.schedule) })),
        ));
    }));
  }
}
