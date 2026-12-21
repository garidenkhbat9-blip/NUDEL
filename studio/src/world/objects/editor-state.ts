import type { Polygon } from "../building-pick";
import { footprintKey } from "../building-mask";
import { normalizeObject, offsetMetres, uniqueName, type AssetMeta, type PlacedObject } from "./model";

export type ChangeReason = "objects" | "selection" | "preview";
export type ObjectPatch = Partial<Omit<PlacedObject, "id" | "assetId">>;

/** A building of the NUDEL map hidden so something else can stand in its place. */
export interface HiddenBuilding {
  /** OpenFreeMap feature id. Shared by a whole group of same-height buildings, so not unique. */
  id: number;
  /** This building's own footprint; drafts saved before it hide the whole map feature. */
  footprint?: Polygon;
  /** Every piece of it in the map tiles (a building on a tile edge is cut in two there). */
  parts?: Polygon[];
  /** Where it was, to list and find it again. */
  lng: number;
  lat: number;
  height: number;
}

export interface WorldDraft {
  objects: PlacedObject[];
  hiddenBuildings: HiddenBuilding[];
}

const HISTORY_LIMIT = 200;

/** Tells hidden buildings apart: by footprint, since one map id covers a whole group. */
export const hiddenKey = (b: HiddenBuilding): string => footprintKey(b.id, b.footprint);

/**
 * The draft world being edited: placed objects, hidden map buildings, the selection and undo/redo.
 * Every committed change is one undo step; a drag is previewed and committed once.
 */
export class EditorState {
  private draft: WorldDraft;
  private selection: string | null = null;
  private past: WorldDraft[] = [];
  private future: WorldDraft[] = [];
  /** Snapshot taken when the current preview (drag) began. */
  private previewStart: WorldDraft | null = null;
  private listeners: ((reason: ChangeReason) => void)[] = [];
  private readonly newId: () => string;

  constructor(initial: readonly PlacedObject[] | Partial<WorldDraft>, newId: () => string = () => crypto.randomUUID()) {
    this.newId = newId;
    const draft: Partial<WorldDraft> = Array.isArray(initial) ? { objects: [...initial] } : (initial as Partial<WorldDraft>);
    this.draft = {
      objects: (draft.objects ?? []).map(normalizeObject),
      hiddenBuildings: [...(draft.hiddenBuildings ?? [])],
    };
  }

  get objects(): readonly PlacedObject[] { return this.draft.objects; }
  get hiddenBuildings(): readonly HiddenBuilding[] { return this.draft.hiddenBuildings; }
  get snapshot(): WorldDraft { return this.draft; }
  get selectedId(): string | null { return this.selection; }
  get selected(): PlacedObject | undefined { return this.find(this.selection); }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
  get historyLength(): number { return this.past.length; }

  find(id: string | null): PlacedObject | undefined {
    return id ? this.draft.objects.find((o) => o.id === id) : undefined;
  }

  onChange(listener: (reason: ChangeReason) => void): void { this.listeners.push(listener); }

  select(id: string | null): void {
    const next = id && this.find(id) ? id : null;
    if (next === this.selection) return;
    this.selection = next;
    this.emit("selection");
  }

  add(asset: AssetMeta, at: { lng: number; lat: number; altitude?: number }, extra: Pick<PlacedObject, "module"> = {}): PlacedObject {
    const object = normalizeObject({
      ...extra,
      id: this.newId(),
      assetId: asset.id,
      name: uniqueName(asset.name, this.draft.objects.map((o) => o.name)),
      lng: at.lng,
      lat: at.lat,
      altitude: at.altitude ?? 0,
      heading: 0, pitch: 0, roll: 0, scale: 1,
      visible: true,
    });
    this.commit({ ...this.draft, objects: [...this.draft.objects, object] }, object.id);
    return object;
  }

  update(id: string, patch: ObjectPatch): void {
    const next = this.patched(id, patch);
    if (next) this.commit({ ...this.draft, objects: next });
  }

  /** Change an object without an undo step (while dragging). Call commitPreview() at the end. */
  preview(id: string, patch: ObjectPatch): void {
    const next = this.patched(id, patch);
    if (!next) return;
    this.previewStart ??= this.draft;
    this.draft = { ...this.draft, objects: next };
    this.emit("preview");
  }

  commitPreview(): void {
    const start = this.previewStart;
    this.previewStart = null;
    if (!start || start === this.draft) return;
    if (JSON.stringify(start) === JSON.stringify(this.draft)) return;
    this.pushHistory(start);
    this.emit("objects");
  }

  remove(id: string): PlacedObject | undefined {
    const object = this.find(id);
    if (!object) return undefined;
    this.commit({ ...this.draft, objects: this.draft.objects.filter((o) => o.id !== id) });
    return object;
  }

  duplicate(id: string): PlacedObject | undefined {
    const source = this.find(id);
    if (!source) return undefined;
    const base = source.name.replace(/ \d+$/, "");
    const copy = normalizeObject({
      ...source,
      ...offsetMetres(source.lng, source.lat, 5, 0),
      id: this.newId(),
      locked: false, // a copy is meant to be placed: it starts unlocked
      name: uniqueName(base, this.draft.objects.map((o) => o.name)),
    });
    this.commit({ ...this.draft, objects: [...this.draft.objects, copy] }, copy.id);
    return copy;
  }

  /**
   * Removes every placement of an asset, also from undo history: the asset's file is deleted,
   * so no undo may bring back an object without its model. Returns how many were removed.
   */
  removeAsset(assetId: string): number {
    this.commitPreview();
    const keep = (d: WorldDraft): WorldDraft => ({ ...d, objects: d.objects.filter((o) => o.assetId !== assetId) });
    const removed = this.draft.objects.length - keep(this.draft).objects.length;
    this.draft = keep(this.draft);
    this.past = this.past.map(keep);
    this.future = this.future.map(keep);
    if (!this.find(this.selection)) this.selection = null;
    if (removed) this.emit("objects");
    return removed;
  }

  hideBuilding(building: HiddenBuilding): void {
    const key = hiddenKey(building);
    if (this.draft.hiddenBuildings.some((b) => hiddenKey(b) === key)) return;
    this.commit({ ...this.draft, hiddenBuildings: [...this.draft.hiddenBuildings, building] });
  }

  /** Shows a hidden building again, by its key (see hiddenKey). */
  showBuilding(key: string): void {
    if (!this.draft.hiddenBuildings.some((b) => hiddenKey(b) === key)) return;
    this.commit({ ...this.draft, hiddenBuildings: this.draft.hiddenBuildings.filter((b) => hiddenKey(b) !== key) });
  }

  showAllBuildings(): void {
    if (this.draft.hiddenBuildings.length) this.commit({ ...this.draft, hiddenBuildings: [] });
  }

  undo(): boolean { return this.travel(this.past, this.future); }
  redo(): boolean { return this.travel(this.future, this.past); }

  private travel(from: WorldDraft[], to: WorldDraft[]): boolean {
    this.commitPreview();
    const state = from.pop();
    if (!state) return false;
    to.push(this.draft);
    this.draft = state;
    if (!this.find(this.selection)) this.selection = null;
    this.emit("objects");
    return true;
  }

  private patched(id: string, patch: ObjectPatch): PlacedObject[] | null {
    const current = this.find(id);
    if (!current) return null;
    // A cleared or invalid number field keeps its previous value.
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => typeof v !== "number" || Number.isFinite(v)),
    ) as ObjectPatch;
    const next = normalizeObject({ ...current, ...clean });
    if (JSON.stringify(next) === JSON.stringify(current)) return null;
    return this.draft.objects.map((o) => (o.id === id ? next : o));
  }

  /** One undo step; `select` changes the selection in the same notification. */
  private commit(next: WorldDraft, select?: string): void {
    this.commitPreview();
    this.pushHistory(this.draft);
    this.draft = next;
    if (select !== undefined) this.selection = select;
    if (!this.find(this.selection)) this.selection = null;
    this.emit("objects");
  }

  private pushHistory(state: WorldDraft): void {
    this.past.push(state);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
  }

  private emit(reason: ChangeReason): void { this.listeners.forEach((l) => l(reason)); }
}
