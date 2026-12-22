type Child = Node | string | null | undefined | false;
type Props = {
  class?: string;
  text?: string;
  attrs?: Record<string, string | number | boolean | undefined>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (event: HTMLElementEventMap[K]) => void }>;
} & Record<string, unknown>;

/** Small element builder. User text only ever goes in as text nodes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { class: className, text, attrs, on, ...rest } = props;
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v === undefined) continue;
    el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const [k, v] of Object.entries(on ?? {})) el.addEventListener(k, v as EventListener);
  Object.assign(el, rest);
  for (const child of children) if (child) el.append(child);
  return el;
}

/** Fixed icon set (static markup, never user input). */
const ICONS = {
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  warn: '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4M12 17.5v.01"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-3 3.5M6.5 7.6C4.3 9.1 3 12 3 12s4 6 9 6a8.8 8.8 0 0 0 4-1"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>',
} as const;

export function icon(name: keyof typeof ICONS): SVGSVGElement {
  const template = document.createElement("template");
  template.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}

export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

const decimal = (digits: number) => new Intl.NumberFormat("mn-MN", { maximumFractionDigits: digits });
export const fmt = {
  mb: (bytes: number) => bytes < 1024 * 1024
    ? `${decimal(1).format(Math.max(0.1, bytes / 1024))} КБ`
    : `${decimal(1).format(bytes / 1024 / 1024)} МБ`,
  count: (n: number) => new Intl.NumberFormat("mn-MN", { notation: n >= 10_000 ? "compact" : "standard" }).format(n),
  metres: (n: number) => decimal(n < 10 ? 2 : 1).format(n),
};
