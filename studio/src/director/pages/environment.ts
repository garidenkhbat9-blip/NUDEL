import { h } from "../../editor/dom";
import type { Environment } from "../content";
import type { ContentStore } from "../store";
import { segmented, toggle } from "../ui";

/** Environment: the look a runner who never chose gets; shown live on the map beside it. */
export class EnvironmentPage {
  private readonly body = h("div", { class: "side-body" });
  private readonly d: { store: ContentStore; preview: (e: Environment) => void };
  constructor(root: HTMLElement, d: { store: ContentStore; preview: (e: Environment) => void }) {
    this.d = d;
    root.replaceChildren(h("h2", { class: "panel-title", text: "Орчин" }), this.body);
  }
  show(): void {
    const { store, preview } = this.d;
    const set = (patch: Partial<Environment>) => { store.set({ environment: { ...store.content.environment, ...patch } }); preview(store.content.environment); };
    const { time, mountains } = store.content.environment;
    this.body.replaceChildren(
      h("p", { class: "field-note", text: "Апп-ын газрын зураг анх ямар харагдахыг энд тогтооно. Хэрэглэгч утсан дээрээ өөрөө сонгосон бол түүний сонголт хэвээр." }),
      segmented("Анхны гэрэлтүүлэг", time, [["auto", "Авто"], ["day", "Өдөр"], ["night", "Шөнө"]] as [Environment["time"], string][], (v) => set({ time: v })),
      h("p", { class: "field-note", text: "Авто — Улаанбаатарын цагаар өдөр, шөнө ээлжилнэ." }),
      toggle("3D уулс (Богд хан, Зайсан)", mountains, (v) => set({ mountains: v })),
      h("p", { class: "field-note", text: "Унтраавал хүчин чадал багатай утсанд газрын зураг хөнгөн ажиллана." }),
    );
    preview(store.content.environment);
  }
}
