import { h } from "../editor/dom";
import { RUNNERS, readReward, type Reward } from "./content";

/**
 * Form pieces of the director pages. They save while the admin types ("input"), so nothing is ever
 * rebuilt when a field loses focus and the click that took the focus still lands.
 */
let count = 0;
type Child = Node | string | null | undefined | false;

export function field(label: string, control: HTMLElement, note?: Child): HTMLElement {
  const input = control.matches("input, select, textarea") ? control : control.querySelector<HTMLElement>("input")!;
  input.id ||= `f${++count}`;
  return h("div", { class: "field" }, h("label", { class: "field-label", text: label, attrs: { for: input.id } }), control,
    note && h("p", { class: "field-note" }, note));
}

export function textInput(value: string, max: number, placeholder: string, set: (v: string) => void): HTMLInputElement {
  const input = h("input", { class: "field-input", type: "text", value, maxLength: max, placeholder, autocomplete: "off" });
  input.addEventListener("input", () => set(input.value));
  return input;
}
export function textArea(value: string, max: number, placeholder: string, set: (v: string) => void): HTMLTextAreaElement {
  const input = h("textarea", { class: "field-input field-area", value, maxLength: max, placeholder, rows: 3 });
  input.addEventListener("input", () => set(input.value));
  return input;
}

/** A number with its unit. Out-of-range typing is kept in range, and shown so when the field is left. */
export function numberInput(value: number, o: { min: number; max: number; step: number; unit: string; label?: string }, set: (v: number) => void): { root: HTMLElement; input: HTMLInputElement } {
  const input = h("input", { class: "field-input", type: "number", value: String(value), min: String(o.min), max: String(o.max), step: String(o.step), inputMode: "decimal", attrs: { "aria-label": o.label } });
  const read = () => {
    const v = input.valueAsNumber;
    return Number.isFinite(v) ? Math.min(o.max, Math.max(o.min, Math.round(v / o.step) * o.step)) : null;
  };
  let last = value;
  input.addEventListener("input", () => { const v = read(); if (v !== null) { last = v; set(v); } });
  input.addEventListener("blur", () => { input.value = String(read() ?? last); });
  return { root: h("div", { class: "unit-field" }, input, h("span", { class: "unit", text: o.unit })), input };
}

export function select(value: string, options: [string, string][], set: (v: string) => void): HTMLSelectElement {
  const el = h("select", { class: "field-input" }, ...options.map(([v, text]) => h("option", { value: v, text })));
  el.value = value;
  el.addEventListener("change", () => set(el.value));
  return el;
}

export function toggle(label: string, checked: boolean, set: (on: boolean) => void): HTMLElement {
  const input = h("input", { type: "checkbox", checked });
  input.addEventListener("change", () => set(input.checked));
  return h("label", { class: "check-row" }, input, h("span", { text: label }));
}

/** One choice out of a few, all visible. */
export function segmented<T extends string | number>(label: string, value: T, options: [T, string][], set: (v: T) => void): HTMLElement {
  const buttons = options.map(([v, text]) => h("button", {
    type: "button", text, attrs: { "aria-pressed": String(v === value) },
    on: { click: () => { buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === v))); set(v); } },
  }));
  return h("div", { class: "field" }, h("span", { class: "field-label", text: label }),
    h("div", { class: "segmented segmented-flat", attrs: { role: "group", "aria-label": label } }, ...buttons));
}

export function rewardSelect(value: Reward, set: (r: Reward) => void): HTMLSelectElement {
  const el = h("select", { class: "field-input" }, h("option", { value: "", text: "Шагналгүй" }),
    ...RUNNERS.map((r) => h("optgroup", { label: r.name }, ...r.looks.map((look, i) => h("option", { value: `${r.id}:${i}`, text: `${r.name} — ${look}` })))));
  el.value = value ? `${value.runner}:${value.look}` : "";
  el.addEventListener("change", () => {
    const [runner, look] = el.value.split(":");
    set(readReward({ runner, look: Number(look) }));
  });
  return el;
}
export const rewardName = (r: Reward) => {
  const runner = r && RUNNERS.find((x) => x.id === r.runner);
  return runner ? `${runner.name} — ${runner.looks[r.look]}` : null;
};

const portraits: Promise<Record<string, string>> = fetch("/runner-portraits.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
export function portrait(runner: string, look = 0): HTMLImageElement {
  const img = h("img", { class: "runner-portrait", alt: "", width: 44, height: 44 });
  void portraits.then((all) => { const src = all[`${runner}-${look + 1}`]; if (src) img.src = src; });
  return img;
}

/** Shown where the published setting has no reader in the app yet. */
export const notInAppYet = () => h("p", { class: "field-note", text: "Апп үүнийг хараахан уншдаггүй: publish хийхэд бичигдээд, апп-ын хэсгийг холбосны дараа ажиллана." });

const num = new Intl.NumberFormat("mn-MN", { maximumFractionDigits: 1 });
export const km = (n: number) => `${num.format(n)} км`;
const when = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** 2026.12.23 14:00, Ulaanbaatar time. */
export const dateText = (ms: number) => when.format(ms).replace(",", "").replace(/-/g, ".");
