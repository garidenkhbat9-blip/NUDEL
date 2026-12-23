import type { PageId } from "./content";

export const PAGES: readonly PageId[] = ["overview", "editor", "missions", "events", "environment", "rules"];
/** Pages that work on the live map, with their panel beside it; the others take the whole width. */
export const MAP_PAGES: readonly PageId[] = ["editor", "missions", "environment"];
const TITLES: Record<PageId, string> = {
  overview: "Overview", editor: "World Editor", missions: "Mission Creator", events: "Event Director", environment: "Environment", rules: "World Rules",
};

/** Switches the Studio's pages; the address keeps the page, so reload and Back work. */
export class Pages {
  current: PageId = "editor";
  private readonly onSwitch: (page: PageId, from: PageId | null) => void;
  constructor(onSwitch: (page: PageId, from: PageId | null) => void) {
    this.onSwitch = onSwitch;
    document.querySelectorAll<HTMLAnchorElement>("a[data-page]").forEach((link) => link.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab opens the page itself
      e.preventDefault();
      this.go(link.dataset.page as PageId);
    }));
    window.addEventListener("popstate", () => this.apply(this.fromAddress(), this.current));
  }
  start(): void { this.apply(this.fromAddress(), null); }

  go(page: PageId): void {
    if (page === this.current) return;
    const query = new URLSearchParams(location.search);
    if (page === "editor") query.delete("page"); else query.set("page", page);
    history.pushState(null, "", `${location.pathname}${query.size ? `?${query}` : ""}`);
    this.apply(page, this.current);
  }

  private fromAddress(): PageId {
    const page = new URLSearchParams(location.search).get("page");
    return PAGES.find((p) => p === page) ?? "editor";
  }
  private apply(page: PageId, from: PageId | null): void {
    this.current = page;
    document.body.dataset.page = page;
    document.title = `${TITLES[page]} — NUDEL World Studio`;
    document.querySelectorAll<HTMLElement>("a[data-page]").forEach((link) => {
      if (link.dataset.page === page) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    document.querySelectorAll<HTMLElement>("[data-pane]").forEach((pane) => { pane.hidden = pane.dataset.pane !== page; });
    document.querySelector<HTMLElement>(".workspace")!.hidden = !MAP_PAGES.includes(page);
    this.onSwitch(page, from);
  }
}
