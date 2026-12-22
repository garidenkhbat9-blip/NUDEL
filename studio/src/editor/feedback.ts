import { h } from "./dom";

/** Short messages with an optional action (e.g. "Буцаах"); announced politely to screen readers. */
export class Toasts {
  private readonly region: HTMLElement;
  constructor(region: HTMLElement) { this.region = region; }

  show(message: string, options: { action?: { label: string; run: () => void }; tone?: "info" | "error"; ms?: number } = {}): void {
    const { action, tone = "info", ms = action ? 8000 : 5000 } = options;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const close = () => { clearTimeout(timer); toast.remove(); };
    const start = () => { clearTimeout(timer); timer = setTimeout(close, ms); };
    const toast = h("div", { class: `toast toast-${tone}`, attrs: { role: tone === "error" ? "alert" : undefined } },
      h("p", { text: message }),
      action && h("button", { class: "toast-action", type: "button", text: action.label, on: { click: () => { action.run(); close(); } } }),
      h("button", { class: "toast-close", type: "button", text: "×", attrs: { "aria-label": "Хаах" }, on: { click: close } }),
    );
    // Hovering or focusing the toast keeps it open long enough to act on.
    toast.addEventListener("pointerenter", () => clearTimeout(timer));
    toast.addEventListener("pointerleave", start);
    toast.addEventListener("focusin", () => clearTimeout(timer));
    toast.addEventListener("focusout", start);
    this.region.append(toast);
    while (this.region.children.length > 3) this.region.firstElementChild?.remove();
    start();
  }
}

/** Promise-based confirmation using the native <dialog> (focus trap and Esc for free). */
export function confirmDialog(dialog: HTMLDialogElement, { title, body, confirm, tone = "danger" }: { title: string; body: string; confirm: string; tone?: "danger" | "primary" }): Promise<boolean> {
  dialog.replaceChildren(
    h("form", { class: "dialog-card", method: "dialog" },
      h("h2", { class: "dialog-title", text: title, attrs: { id: "dialog-title" } }),
      h("p", { class: "dialog-body", text: body }),
      h("div", { class: "dialog-actions" },
        h("button", { class: "btn btn-ghost", type: "submit", value: "cancel", text: "Болих", attrs: { autofocus: true } }),
        h("button", { class: `btn btn-${tone}`, type: "submit", value: "confirm", text: confirm }),
      ),
    ),
  );
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
  });
}
