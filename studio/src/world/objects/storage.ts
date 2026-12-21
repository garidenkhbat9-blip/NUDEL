import type { AssetMeta } from "./model";
import type { WorldDraft } from "./editor-state";

/**
 * Where the draft world lives. Today: the browser (IndexedDB).
 * Next: Cloudflare (R2 for model files keyed by SHA-256, D1 for metadata and objects) behind this same interface.
 */
export interface WorldStorage {
  listAssets(): Promise<AssetMeta[]>;
  getAssetFile(id: string): Promise<Blob | undefined>;
  putAsset(meta: AssetMeta, file: Blob): Promise<void>;
  updateAsset(meta: AssetMeta): Promise<void>;
  deleteAsset(id: string): Promise<void>;
  loadDraft(): Promise<WorldDraft>;
  saveDraft(draft: WorldDraft): Promise<void>;
}

const DB_NAME = "nudel-world-studio";
const DB_VERSION = 1;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export class IndexedDbStorage implements WorldStorage {
  private db: Promise<IDBDatabase>;

  constructor(name = DB_NAME) {
    this.db = new Promise((resolve, reject) => {
      const open = indexedDB.open(name, DB_VERSION);
      open.onupgradeneeded = () => {
        const db = open.result;
        db.createObjectStore("assets", { keyPath: "id" });
        db.createObjectStore("files");
        db.createObjectStore("world");
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
      open.onblocked = () => reject(new Error("Studio өөр цонхонд нээлттэй байна. Тэр цонхыг хаагаад дахин ачаална уу."));
    });
  }

  async listAssets(): Promise<AssetMeta[]> {
    const db = await this.db;
    const assets = await request(db.transaction("assets").objectStore("assets").getAll() as IDBRequest<AssetMeta[]>);
    return assets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getAssetFile(id: string): Promise<Blob | undefined> {
    const db = await this.db;
    return request(db.transaction("files").objectStore("files").get(id) as IDBRequest<Blob | undefined>);
  }

  async putAsset(meta: AssetMeta, file: Blob): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(["assets", "files"], "readwrite");
    tx.objectStore("assets").put(meta);
    tx.objectStore("files").put(file, meta.id);
    await done(tx);
  }

  async updateAsset(meta: AssetMeta): Promise<void> {
    const db = await this.db;
    const tx = db.transaction("assets", "readwrite");
    tx.objectStore("assets").put(meta);
    await done(tx);
  }

  async deleteAsset(id: string): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(["assets", "files"], "readwrite");
    tx.objectStore("assets").delete(id);
    tx.objectStore("files").delete(id);
    await done(tx);
  }

  async loadDraft(): Promise<WorldDraft> {
    const db = await this.db;
    const saved = await request(db.transaction("world").objectStore("world").get("draft") as IDBRequest<Partial<WorldDraft> | undefined>);
    return { objects: saved?.objects ?? [], hiddenBuildings: saved?.hiddenBuildings ?? [] };
  }

  async saveDraft(draft: WorldDraft): Promise<void> {
    const db = await this.db;
    const tx = db.transaction("world", "readwrite");
    tx.objectStore("world").put({ ...draft, savedAt: new Date().toISOString() }, "draft");
    await done(tx);
  }
}

/** For tests and as a fallback when the browser blocks IndexedDB (some private windows). */
export class MemoryStorage implements WorldStorage {
  private assets = new Map<string, AssetMeta>();
  private files = new Map<string, Blob>();
  private draft: WorldDraft = { objects: [], hiddenBuildings: [] };
  async listAssets() { return [...this.assets.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  async getAssetFile(id: string) { return this.files.get(id); }
  async putAsset(meta: AssetMeta, file: Blob) { this.assets.set(meta.id, meta); this.files.set(meta.id, file); }
  async updateAsset(meta: AssetMeta) { this.assets.set(meta.id, meta); }
  async deleteAsset(id: string) { this.assets.delete(id); this.files.delete(id); }
  async loadDraft() { return structuredClone(this.draft); }
  async saveDraft(draft: WorldDraft) { this.draft = structuredClone(draft); }
}

/** Saves at most once per `delayMs`, always the latest state; reports progress. */
export function debouncedSaver(
  save: (draft: WorldDraft) => Promise<void>,
  onState: (state: "saving" | "saved" | "error") => void,
  delayMs = 300,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: WorldDraft | undefined;
  let running: Promise<void> = Promise.resolve();
  const flush = () => {
    timer = undefined;
    const draft = latest;
    if (!draft) return running;
    latest = undefined;
    running = running.then(() => save(draft)).then(
      () => { if (!latest && !timer) onState("saved"); },
      (error) => { console.error("[Studio] save failed", error); onState("error"); },
    );
    return running;
  };
  return {
    schedule(draft: WorldDraft) {
      latest = draft;
      onState("saving");
      clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush: () => { clearTimeout(timer); return flush(); },
  };
}
