import { emptyContent, readContent, type Content } from "./content";

const KEY = "studio-content";

/** The content draft: kept in this browser, saved on every change. */
export class ContentStore {
  private value: Content;
  private listeners: (() => void)[] = [];
  private readonly storage: Pick<Storage, "getItem" | "setItem"> | null;
  /** True when the last change could not be saved. */
  failed = false;

  constructor(storage: Pick<Storage, "getItem" | "setItem"> | null) {
    this.storage = storage;
    let stored: unknown = null;
    try { stored = JSON.parse(storage?.getItem(KEY) ?? "null"); } catch { /* an unreadable draft starts fresh */ }
    this.value = stored ? readContent(stored) : emptyContent();
  }
  get content(): Content { return this.value; }
  onChange(listener: () => void): void { this.listeners.push(listener); }

  set(next: Partial<Content>): void {
    this.value = { ...this.value, ...next };
    try { this.storage?.setItem(KEY, JSON.stringify(this.value)); this.failed = !this.storage; } catch { this.failed = true; }
    for (const listener of this.listeners) listener();
  }
  updateMission(id: string, patch: Partial<Content["missions"][number]>): void {
    this.set({ missions: this.value.missions.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  }
  updateEvent(id: string, patch: Partial<Content["events"][number]>): void {
    this.set({ events: this.value.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  }
  /** Also drops the mission from the events that used it. */
  removeMission(id: string): void {
    this.set({
      missions: this.value.missions.filter((m) => m.id !== id),
      events: this.value.events.map((e) => ({ ...e, missionIds: e.missionIds.filter((m) => m !== id) })),
    });
  }
}
