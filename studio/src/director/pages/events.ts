import { h } from "../../editor/dom";
import type { Toasts } from "../../editor/feedback";
import { DAY, KM_BONUSES, LIMITS, eventProblem, eventStatus, fromLocalInput, newEvent, toLocalInput, type EventStatus, type GameEvent } from "../content";
import type { ContentStore } from "../store";
import { dateText, field, km, notInAppYet, numberInput, rewardSelect, segmented, textArea, textInput, toggle } from "../ui";

export const STATUS: Record<EventStatus, [string, string]> = {
  live: ["Явагдаж байна", "chip-on"], soon: ["Удахгүй", "chip-soon"], over: ["Дууссан", ""], off: ["Унтраалттай", ""],
};
const ORDER: EventStatus[] = ["live", "soon", "off", "over"];

/** Event Director: events by status on the left, the chosen event's form on the right. */
export class EventsPage {
  private id: string | null = null;
  private readonly list = h("div", { class: "master" });
  private readonly form = h("div", { class: "detail" });
  private status = h("p", { class: "field-note", attrs: { role: "status" } });
  private readonly d: { store: ContentStore; toasts: Toasts };
  constructor(root: HTMLElement, d: { store: ContentStore; toasts: Toasts }) {
    this.d = d;
    root.replaceChildren(h("div", { class: "page-head" }, h("h2", { text: "Эвент" }),
      h("p", { text: "Тодорхой хугацаанд км-ийг нэмж тооцох, зорилгод хүрсэнд шагнал өгөх, тусгай даалгавар нээх." }), notInAppYet()),
    h("div", { class: "master-detail" }, this.list, this.form));
    d.store.onChange(() => { this.renderList(); this.renderStatus(); });
  }
  private get event() { return this.d.store.content.events.find((e) => e.id === this.id); }
  show(): void {
    if (!this.event) this.id = this.sorted()[0]?.id ?? null;
    this.renderList(); this.renderForm();
  }
  edit(id: string | null): void { this.id = id; this.show(); }

  private sorted(): GameEvent[] {
    const now = Date.now();
    return [...this.d.store.content.events].sort((a, b) => ORDER.indexOf(eventStatus(a, now)) - ORDER.indexOf(eventStatus(b, now)) || a.startsAt - b.startsAt);
  }
  private add(): void {
    const e = newEvent(Date.now());
    this.d.store.set({ events: [...this.d.store.content.events, e] });
    this.edit(e.id);
    this.form.querySelector<HTMLInputElement>("input[type=text]")?.focus();
  }
  private remove(e: GameEvent): void {
    const { events } = this.d.store.content;
    this.d.store.set({ events: events.filter((x) => x.id !== e.id) });
    this.edit(null);
    this.d.toasts.show(`«${e.name || "Нэргүй эвент"}» устгагдлаа.`, { action: { label: "Буцаах", run: () => { this.d.store.set({ events }); this.edit(e.id); } } });
  }

  private renderList(): void {
    const now = Date.now(), events = this.sorted();
    this.list.replaceChildren(
      h("button", { class: "btn btn-primary btn-wide", type: "button", text: "Эвент нэмэх", on: { click: () => this.add() } }),
      h("ul", { class: "entry-list" }, ...events.map((e) => {
        const status = eventStatus(e, now), [label, tone] = e.enabled && eventProblem(e) ? ["Дутуу", "chip-warn"] : STATUS[status];
        return h("li", {}, h("button", { class: "entry", type: "button", attrs: { "aria-current": e.id === this.id ? "true" : undefined }, on: { click: () => this.edit(e.id) } },
          h("span", { class: "entry-title", text: e.name || "Нэргүй эвент" }),
          h("span", { class: "entry-text", text: `${dateText(e.startsAt)} – ${dateText(e.endsAt)}` }),
          h("span", { class: `chip ${tone}`, text: label })));
      })),
    );
  }

  private renderStatus(): void {
    const e = this.event;
    if (!e) return;
    const now = Date.now(), problem = eventProblem(e), days = Math.round(((e.endsAt - e.startsAt) / DAY) * 10) / 10;
    this.status.classList.toggle("is-warn", !!problem);
    this.status.textContent = problem ?? {
      off: "Унтраалттай тул publish-д орохгүй.",
      soon: `${dateText(e.startsAt)}-д эхэлж, ${days} хоног үргэлжилнэ.`,
      live: `Одоо явагдаж байна. ${dateText(e.endsAt)}-д дуусна.`,
      over: "Дууссан тул publish-д орохгүй. Дахин хийх бол огноог нь өөрчилнө үү.",
    }[eventStatus(e, now)];
  }

  private renderForm(): void {
    const e = this.event;
    if (!e) {
      this.form.replaceChildren(h("div", { class: "blank" }, h("h3", { text: "Эвент алга" }),
        h("p", { text: "Жишээ нь: Цагаан сарын 3 хоногт км 2 дахин тоологдоно, эсвэл 7 хоногт 20 км гүйвэл шинэ дүр." })));
      return;
    }
    const set = (patch: Partial<GameEvent>) => this.d.store.updateEvent(e.id, patch);
    const time = (value: number, save: (ms: number) => void) => {
      const input = h("input", { class: "field-input", type: "datetime-local", value: toLocalInput(value) });
      input.addEventListener("input", () => { const ms = fromLocalInput(input.value); if (ms !== null) save(ms); });
      return input;
    };
    const goal = numberInput(e.goalKm, { min: 0, max: LIMITS.km, step: 0.5, unit: "км", label: "Эвентийн зорилго, км" }, (goalKm) => set({ goalKm }));
    const { missions } = this.d.store.content;
    this.form.replaceChildren(
      this.status,
      h("div", { class: "form-grid" },
        field("Нэр", textInput(e.name, LIMITS.name, "Цагаан сарын гүйлт", (name) => set({ name }))),
        field("Тайлбар", textArea(e.description, LIMITS.description, "Хэрэглэгчид юу болохыг хэлнэ", (description) => set({ description }))),
        h("div", { class: "field-grid" },
          field("Эхлэх", time(e.startsAt, (startsAt) => set({ startsAt }))),
          field("Дуусах", time(e.endsAt, (endsAt) => set({ endsAt })))),
        h("p", { class: "field-note", text: "Улаанбаатарын цагаар." }),
        segmented("Дүр нээхэд км-ийг тооцох нь", e.kmBonus, KM_BONUSES.map((b) => [b, b === 1 ? "Хэвийн" : `×${b}`] as [number, string]), (kmBonus) => set({ kmBonus })),
        h("div", { class: "field-grid" },
          field("Зорилго", goal.root, "0 бол зорилгогүй."),
          field("Зорилгод хүрсэн шагнал", rewardSelect(e.reward, (reward) => set({ reward })))),
        h("fieldset", { class: "plain-set" }, h("legend", { class: "field-label", text: "Зөвхөн энэ эвентийн үеэр нээлттэй даалгавар" }),
          ...(missions.length
            ? missions.map((m) => toggle(m.name || "Нэргүй даалгавар", e.missionIds.includes(m.id), (on) => {
              const ids = (this.event ?? e).missionIds.filter((x) => x !== m.id);
              set({ missionIds: on ? [...ids, m.id] : ids });
            }))
            : [h("p", { class: "field-note", text: "Даалгавар алга. Mission Creator дээр нэмнэ." })])),
        toggle("Идэвхтэй — publish-д орно", e.enabled, (enabled) => set({ enabled })),
        h("div", {}, h("button", { class: "btn btn-ghost danger", type: "button", text: "Эвент устгах", on: { click: () => this.remove(this.event ?? e) } }))),
    );
    this.renderStatus();
  }
}
export const eventSummary = (e: GameEvent) => [e.kmBonus > 1 && `км ×${e.kmBonus}`, e.goalKm > 0 && `зорилго ${km(e.goalKm)}`].filter(Boolean).join(" · ");
