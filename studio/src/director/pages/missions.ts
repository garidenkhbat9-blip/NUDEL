import { h, icon } from "../../editor/dom";
import type { Toasts } from "../../editor/feedback";
import { LIMITS, missionProblem, newMission, pointsLength, type Mission, type MissionKind } from "../content";
import type { MissionMap } from "../mission-map";
import type { ContentStore } from "../store";
import { field, km, numberInput, rewardName, notInAppYet, rewardSelect, segmented, textArea, textInput, toggle } from "../ui";

const KINDS: [MissionKind, string][] = [["visit", "Газар очих"], ["distance", "Зай гүйх"], ["territory", "Газар эзлэх"]];
export const missionGoal = (m: Mission) => m.kind === "visit"
  ? `${m.points.length} цэг${m.ordered ? ", дарааллаар" : ""}`
  : m.kind === "distance" ? `Нэг гүйлтээр ${km(m.target)}` : `Нэг гүйлтээр ${m.target} шинэ нүд`;

/** Mission Creator: a list, or the form of one mission beside the live map. */
export class MissionsPage {
  private id: string | null = null;
  private open = false;
  private readonly list = h("div", { class: "side-body" });
  private readonly form = h("div", { class: "side-body" });
  private points = h("div");
  private readonly d: { store: ContentStore; map: MissionMap; toasts: Toasts };
  constructor(root: HTMLElement, d: { store: ContentStore; map: MissionMap; toasts: Toasts }) {
    this.d = d;
    root.replaceChildren(h("h2", { class: "panel-title", text: "Даалгавар" }), this.list, this.form);
    d.store.onChange(() => {
      if (this.id && !this.mission) this.id = null;
      this.renderList();
      this.renderPoints();
      if (this.open) d.map.show(this.mission);
    });
    this.edit(null);
  }
  private get mission() { return this.d.store.content.missions.find((m) => m.id === this.id); }

  show(): void { this.open = true; this.d.map.show(this.mission); this.renderList(); }
  hide(): void { this.open = false; this.d.map.show(undefined); }
  /** Points come from the map (MissionMap). */
  setPoints(points: Mission["points"]): void { if (this.id) this.d.store.updateMission(this.id, { points }); }

  edit(id: string | null): void {
    this.id = id;
    this.renderList();
    this.renderForm();
    this.list.hidden = !!this.mission;
    this.form.hidden = !this.mission;
    if (this.open) { this.d.map.show(this.mission); this.d.map.focus(); }
  }

  private add(): void {
    const m = newMission();
    this.d.store.set({ missions: [m, ...this.d.store.content.missions] });
    this.edit(m.id);
    this.form.querySelector<HTMLInputElement>("input[type=text]")?.focus();
  }
  private remove(m: Mission): void {
    const { missions, events } = this.d.store.content;
    this.d.store.removeMission(m.id);
    this.edit(null);
    this.d.toasts.show(`«${m.name || "Нэргүй даалгавар"}» устгагдлаа.`, { action: { label: "Буцаах", run: () => this.d.store.set({ missions, events }) } });
  }

  private renderList(): void {
    const { missions } = this.d.store.content;
    this.list.replaceChildren(
      h("button", { class: "btn btn-primary btn-wide", type: "button", text: "Даалгавар нэмэх", on: { click: () => this.add() } }),
      missions.length
        ? h("ul", { class: "entry-list" }, ...missions.map((m) => {
          const problem = missionProblem(m);
          return h("li", {}, h("button", { class: "entry", type: "button", on: { click: () => this.edit(m.id) } },
            h("span", { class: "entry-title", text: m.name || "Нэргүй даалгавар" }),
            h("span", { class: "entry-text", text: [missionGoal(m), rewardName(m.reward)].filter(Boolean).join(" · ") }),
            !m.enabled ? h("span", { class: "chip", text: "Унтраалттай" }) : problem ? h("span", { class: "chip chip-warn", text: "Дутуу" }) : h("span", { class: "chip chip-on", text: "Идэвхтэй" })));
        }))
        : h("p", { class: "empty-note", text: "Даалгавар алга. Жишээ нь: «Зайсан толгойд хүр», «Нэг гүйлтээр 5 км», «30 шинэ нүд эзэл»." }),
      notInAppYet(),
    );
  }

  private renderForm(): void {
    const m = this.mission;
    if (!m) { this.form.replaceChildren(); return; }
    const set = (patch: Partial<Mission>) => this.d.store.updateMission(m.id, patch);
    this.points = h("div");
    const radius = numberInput(m.radius, { min: LIMITS.radius[0], max: LIMITS.radius[1], step: 5, unit: "м" }, (v) => set({ radius: v }));
    const target = numberInput(m.target, m.kind === "distance"
      ? { min: 0.5, max: 100, step: 0.5, unit: "км" } : { min: 1, max: LIMITS.cells, step: 1, unit: "нүд" }, (v) => set({ target: v }));
    this.form.replaceChildren(
      h("button", { class: "btn-small back-btn", type: "button", text: "‹ Бүх даалгавар", on: { click: () => this.edit(null) } }),
      field("Нэр", textInput(m.name, LIMITS.name, "Зайсан толгойд хүр", (name) => set({ name }))),
      field("Тайлбар", textArea(m.description, LIMITS.description, "Юу хийхийг нэг өгүүлбэрээр", (description) => set({ description }))),
      segmented("Төрөл", m.kind, KINDS, (kind) => { set({ kind, target: kind === "territory" ? 30 : 5 }); this.renderForm(); }),
      ...(m.kind === "visit" ? [
        this.points,
        field("Цэгт хэр ойртох", radius.root, "GPS хотод 10–30 м зөрдөг тул 40 м-ээс багасгахгүй байх нь дээр."),
        toggle("Цэгүүдийг дарааллаар нь гүйх", m.ordered, (ordered) => set({ ordered })),
      ] : [field(m.kind === "distance" ? "Нэг гүйлтээр гүйх зай" : "Нэг гүйлтээр эзлэх шинэ нүд", target.root)]),
      field("Шагнал", rewardSelect(m.reward, (reward) => set({ reward })), "Биелүүлсэн хүнд энэ дүр км-ээс үл хамааран нээгдэнэ."),
      toggle("Идэвхтэй — publish-д орно", m.enabled, (enabled) => set({ enabled })),
      h("button", { class: "btn btn-ghost danger btn-wide", type: "button", on: { click: () => this.remove(this.mission ?? m) } }, "Устгах"),
    );
    this.renderPoints();
  }

  private renderPoints(): void {
    const m = this.mission;
    if (!m || m.kind !== "visit") return;
    this.points.replaceChildren(
      h("h3", { class: "section-title", text: `Цэгүүд (${m.points.length})` }),
      h("p", { class: "field-note", text: m.points.length ? "Газрын зураг дээр дарж цэг нэмнэ, чирж зөөнө." : "Газрын зураг дээр дарж эхний цэгээ тавина уу." }),
      m.points.length > 0 ? h("ol", { class: "route-list" }, ...m.points.map((p, i) => h("li", { class: "route-row" },
        h("span", { class: "route-label", text: `${i + 1}. ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` }),
        h("button", { class: "icon-btn icon-btn-small danger", type: "button", attrs: { "aria-label": `${i + 1}-р цэгийг устгах` }, on: { click: () => this.setPoints(m.points.filter((_, k) => k !== i)) } }, icon("trash"))))) : "",
      m.points.length > 1 ? h("p", { class: "field-note", text: `Цэгүүдийн хооронд шулуунаар ${km(pointsLength(m.points) / 1000)}. Гудамжаар үүнээс урт.` }) : "",
    );
  }
}
