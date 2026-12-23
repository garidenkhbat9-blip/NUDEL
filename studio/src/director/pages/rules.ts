import { h } from "../../editor/dom";
import type { Toasts } from "../../editor/feedback";
import { LIMITS, RUNNERS, defaultRules, lastUnlock, roundKm, spreadRules, type Rules } from "../content";
import type { ContentStore } from "../store";
import { field, km, notInAppYet, numberInput, portrait, segmented } from "../ui";

/** World Rules: how many kilometres open each runner and its second look. */
export class RulesPage {
  private weekly = 10;
  private readonly body = h("div", { class: "rule-list" });
  private readonly summary = h("p", { class: "rule-summary", attrs: { role: "status" } });
  private readonly total = numberInput(150, { min: 5, max: LIMITS.km, step: 5, unit: "км" }, () => { /* applied by its button */ });
  private times = new Map<string, HTMLElement>();
  private readonly d: { store: ContentStore; toasts: Toasts };
  constructor(root: HTMLElement, d: { store: ContentStore; toasts: Toasts }) {
    this.d = d;
    root.replaceChildren(
      h("div", { class: "page-head" }, h("h2", { text: "Дүр нээх дүрэм" }),
        h("p", { text: "Хэрэглэгчийн нийт гүйсэн км энэ тоонд хүрэхэд дүр нээгдэнэ. 0 км бол эхнээсээ нээлттэй." }), notInAppYet()),
      h("div", { class: "rule-tools" },
        h("form", { class: "rule-total", on: { submit: (e) => { e.preventDefault(); this.apply(spreadRules(this.rules, this.total.input.valueAsNumber || 150), "Бүх дүрийн км-ийг шинэ нийлбэрт тааруулж тараалаа."); } } },
          field("Бүх дүр нээгдэх км", this.total.root), h("button", { class: "btn btn-ghost", type: "submit", text: "Тараах" })),
        segmented("Хугацааг тооцох: 7 хоногт", this.weekly, [[5, "5 км"], [10, "10 км"], [20, "20 км"]] as [number, string][], (v) => { this.weekly = v; this.renderTimes(); }),
        h("button", { class: "btn btn-ghost", type: "button", text: "Анхны тоо руу буцаах", on: { click: () => this.apply(defaultRules(), "Анхны км-үүд сэргэлээ.") } })),
      this.summary,
      h("div", { class: "rule-row rule-header", attrs: { "aria-hidden": "true" } }, h("span"), h("span", { text: "Дүр" }), h("span", { text: "Нээгдэх" }), h("span", { text: "2 дахь өнгө" }), h("span", { text: "Хугацаа" })),
      this.body);
    // Rows go back in order once the admin has left the list, never under their hands.
    this.body.addEventListener("focusout", (e) => { if (!this.body.contains(e.relatedTarget as Node | null)) this.renderRows(); });
    d.store.onChange(() => this.renderTimes());
  }
  private get rules(): Rules { return this.d.store.content.rules; }
  show(): void { this.total.input.value = String(lastUnlock(this.rules)); this.renderRows(); }

  private apply(rules: Rules, message: string): void {
    const before = this.rules;
    this.d.store.set({ rules });
    this.show();
    this.d.toasts.show(message, { action: { label: "Буцаах", run: () => { this.d.store.set({ rules: before }); this.show(); } } });
  }

  private renderRows(): void {
    const order = [...RUNNERS].sort((a, b) => this.rules[a.id][0] - this.rules[b.id][0]);
    this.times.clear();
    this.body.replaceChildren(...order.map((r) => {
      const [first, second] = this.rules[r.id];
      const save = (look: number, value: number) => {
        const next = [...this.rules[r.id]];
        next[look] = roundKm(value);
        this.d.store.set({ rules: { ...this.rules, [r.id]: next } });
      };
      const a = numberInput(first, { min: 0, max: LIMITS.km, step: 0.5, unit: "км", label: `${r.name}: нээгдэх км` }, (v) => save(0, v));
      const b = numberInput(second, { min: 0, max: LIMITS.km, step: 0.5, unit: "км", label: `${r.name}, «${r.looks[1]}»: нээгдэх км` }, (v) => save(1, v));
      // A second look cannot open before its runner.
      const keepOrder = () => { const [x, y] = this.rules[r.id]; if (y < x) { save(1, x); b.input.value = String(x); } };
      a.input.addEventListener("blur", keepOrder);
      b.input.addEventListener("blur", keepOrder);
      const time = h("span", { class: "rule-time" });
      this.times.set(r.id, time);
      return h("div", { class: "rule-row" }, portrait(r.id),
        h("span", { class: "rule-name" }, h("strong", { text: r.name }), h("span", { text: r.looks.join(" / ") })), a.root, b.root, time);
    }));
    this.renderTimes();
  }

  private renderTimes(): void {
    for (const [id, el] of this.times) {
      const need = this.rules[id][0];
      const weeks = need / this.weekly;
      el.textContent = need === 0 ? "Эхнээсээ" : weeks < 1 ? "1 долоо хоногт" : `~${Math.round(weeks)} долоо хоног`;
    }
    const free = RUNNERS.filter((r) => this.rules[r.id][0] === 0);
    this.summary.classList.toggle("is-warn", !free.length);
    this.summary.textContent = free.length
      ? `Эхнээсээ нээлттэй ${free.length} дүр. Сүүлийн дүр ${km(lastUnlock(this.rules))}-т нээгдэнэ — 7 хоногт ${km(this.weekly)} гүйвэл ${Math.ceil(lastUnlock(this.rules) / this.weekly)} долоо хоног.`
      : "Шинэ хэрэглэгчид нээлттэй дүр алга. Дор хаяж нэг дүрийг 0 км болгоно уу.";
  }
}
