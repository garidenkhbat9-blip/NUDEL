import type { EditorState } from "../world/objects/editor-state";
import type { WorldStorage } from "../world/objects/storage";
import { MAX_PUBLISHED_FILE, PUBLISHED_DIR, createPublishedWorld } from "../world/published";
import { confirmDialog, type Toasts } from "./feedback";
import { h } from "./dom";

/**
 * Publish: writes the draft world into the NUDEL project folder (NUDEL/map/public/world/), from
 * where a git push deploys it with the map, so the NUDEL app shows it. The admin picks the NUDEL
 * folder once; the browser remembers it (and asks again for permission in a new session).
 */

type Permission = "granted" | "denied" | "prompt";
interface DirHandle extends FileSystemDirectoryHandle {
  queryPermission?(o: { mode: "readwrite" }): Promise<Permission>;
  requestPermission?(o: { mode: "readwrite" }): Promise<Permission>;
}
type Picker = (o: { id?: string; mode?: "readwrite"; startIn?: string }) => Promise<DirHandle>;

const DB = "nudel-studio-publish";
const KEY = "folder";
const LAST = "studio-last-publish";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("handles");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function savedFolder(): Promise<DirHandle | undefined> {
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const get = d.transaction("handles").objectStore("handles").get(KEY);
      get.onsuccess = () => resolve(get.result as DirHandle | undefined);
      get.onerror = () => resolve(undefined);
    });
  } catch { return undefined; }
}
async function saveFolder(handle: DirHandle): Promise<void> {
  try {
    const d = await db();
    d.transaction("handles", "readwrite").objectStore("handles").put(handle, KEY);
  } catch { /* asked again next time */ }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** The NUDEL folder holds map/package.json; the admin may also pick map/ itself. */
async function mapFolder(root: DirHandle): Promise<FileSystemDirectoryHandle | null> {
  const has = async (dir: FileSystemDirectoryHandle) => { try { await dir.getFileHandle("package.json"); await dir.getDirectoryHandle("public"); return true; } catch { return false; } };
  try { const map = await root.getDirectoryHandle("map"); if (await has(map)) return map; } catch { /* not the NUDEL folder */ }
  return root.name === "map" && (await has(root)) ? root : null;
}

async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Blob | string): Promise<void> {
  const file = await dir.getFileHandle(name, { create: true });
  const out = await file.createWritable();
  await out.write(data);
  await out.close();
}

export class Publisher {
  private busy = false;
  private readonly deps: { state: EditorState; storage: WorldStorage; toasts: Toasts; dialog: HTMLDialogElement };
  private readonly button: HTMLButtonElement;
  private readonly note: HTMLElement;
  constructor(deps: Publisher["deps"], button: HTMLButtonElement, note: HTMLElement) {
    this.deps = deps;
    this.button = button;
    this.note = note;
    button.disabled = false;
    button.addEventListener("click", () => void this.publish());
    this.showLast();
  }

  private showLast(): void {
    const last = localStorage.getItem(LAST);
    this.note.textContent = last
      ? `Сүүлд publish хийсэн: ${new Date(last).toLocaleString("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" })} · push хийсний дараа апп дээр гарна.`
      : "Publish — NUDEL хавтас руу бичээд push хийхэд апп дээр гарна.";
  }

  /** The NUDEL folder, with write permission: remembered, or picked now (needs the click). */
  private async folder(): Promise<{ root: DirHandle; map: FileSystemDirectoryHandle } | null> {
    const picker = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
    if (!picker) {
      this.deps.toasts.show("Энэ браузер хавтас руу бичиж чадахгүй. Publish-ийг Chrome эсвэл Edge дээр хийнэ үү.", { tone: "error", ms: 9000 });
      return null;
    }
    let root = await savedFolder();
    if (root) {
      const state = (await root.queryPermission?.({ mode: "readwrite" })) ?? "prompt";
      if (state !== "granted" && (await root.requestPermission?.({ mode: "readwrite" })) !== "granted") root = undefined;
    }
    if (root) {
      const map = await mapFolder(root);
      if (map) return { root, map };
    }
    const ok = await confirmDialog(this.deps.dialog, {
      title: "NUDEL хавтсаа сонгоно уу",
      body: "Дараагийн цонхонд map, studio хавтас агуулсан NUDEL хавтсаа сонгоно уу (жишээ нь Documents\\NUDEL). Браузер «засах эрх» асуухад зөвшөөрнө үү. Нэг удаа сонгоход дараа нь санана.",
      confirm: "Хавтас сонгох", tone: "primary",
    });
    if (!ok) return null;
    try {
      root = await picker({ id: "nudel-project", mode: "readwrite", startIn: "documents" });
    } catch { return null; } // closed the picker
    const map = await mapFolder(root);
    if (!map) {
      this.deps.toasts.show(`«${root.name}» дотор map хавтас (package.json-тэй) олдсонгүй. NUDEL хавтсаа сонгоно уу.`, { tone: "error", ms: 9000 });
      return null;
    }
    await saveFolder(root);
    return { root, map };
  }

  async publish(): Promise<void> {
    if (this.busy) return;
    const { state, storage, toasts, dialog } = this.deps;
    const metas = await storage.listAssets();
    const { world, missing } = createPublishedWorld(state.objects, state.hiddenBuildings, metas);
    if (missing.length) {
      toasts.show(`${missing.length} объектын 3D загвар Library-д алга тул publish-д орохгүй.`, { tone: "error", ms: 9000 });
    }
    const files = Object.entries(world.assets);
    const tooBig = files.filter(([, a]) => a.bytes > MAX_PUBLISHED_FILE);
    if (tooBig.length) {
      await confirmDialog(dialog, {
        title: "Загвар хэт том байна",
        body: `${tooBig.map(([, a]) => `«${a.name}» (${mb(a.bytes)})`).join(", ")} — Cloudflare 25 MB-аас том файл хүлээж авдаггүй. Blender-ээс Draco шахалттай, жижиг текстуртай экспортлоод Library-д дахин оруулна уу.`,
        confirm: "Ойлголоо", tone: "primary",
      });
      return;
    }
    const total = files.reduce((s, [, a]) => s + a.bytes, 0);
    const go = await confirmDialog(dialog, {
      title: "Publish хийх үү?",
      body: `${world.objects.length} объект, ${world.hidden.length} нуусан барилга, ${files.length} 3D загвар (${mb(total)}) NUDEL\\map\\public\\${PUBLISHED_DIR} хавтсанд бичигдэнэ. Өмнөх publish-ийг солино. Push хийсний дараа газрын зураг болон апп дээр гарна.`,
      confirm: "Publish", tone: "primary",
    });
    if (!go) return;
    const target = await this.folder();
    if (!target) return;

    this.busy = true;
    this.button.disabled = true;
    const label = this.button.textContent;
    this.button.textContent = "Бичиж байна…";
    try {
      const pub = await target.map.getDirectoryHandle("public");
      const dir = await pub.getDirectoryHandle(PUBLISHED_DIR, { create: true });
      const assetsDir = await dir.getDirectoryHandle("assets", { create: true });
      const keep = new Set<string>();
      for (const [id, asset] of files) {
        const blob = await storage.getAssetFile(id);
        if (!blob) throw new Error(`«${asset.name}» загварын файл олдсонгүй`);
        const name = asset.file.slice("assets/".length);
        keep.add(name);
        await writeFile(assetsDir, name, blob);
      }
      // Models no longer used leave the published folder (only the model files Publish wrote).
      if (typeof assetsDir.values === "function") {
        const stale: string[] = [];
        for await (const entry of assetsDir.values()) if (entry.kind === "file" && /\.(glb|gltf)$/i.test(entry.name) && !keep.has(entry.name)) stale.push(entry.name);
        for (const name of stale) await assetsDir.removeEntry(name);
      }
      // world.json last: the map never sees a world whose models are not written yet.
      await writeFile(dir, "world.json", JSON.stringify(world, null, 1));
      localStorage.setItem(LAST, world.publishedAt);
      this.showLast();
      this.done(target.root.name === "map" ? "NUDEL" : target.root.name);
    } catch (error) {
      console.error("[Studio] publish failed", error);
      toasts.show(`Publish амжилтгүй: ${error instanceof Error ? error.message : String(error)}`, { tone: "error", ms: 10000 });
    } finally {
      this.busy = false;
      this.button.disabled = false;
      this.button.textContent = label;
    }
  }

  /** Tells the admin the last step: push, and the app shows it a few minutes later. */
  private done(folder: string): void {
    const commands = `cd /d C:\\Users\\DELL\\Documents\\${folder}\ngit add -A\ngit commit -m "World publish"\ngit push`;
    const dialog = this.deps.dialog;
    dialog.replaceChildren(
      h("form", { class: "dialog-card", method: "dialog" },
        h("h2", { class: "dialog-title", text: "Publish бэлэн боллоо", attrs: { id: "dialog-title" } }),
        h("p", { class: "dialog-body", text: "Ертөнц NUDEL\\map\\public\\world хавтсанд бичигдлээ. Одоо cmd дээр push хийнэ үү: 2–3 минутын дараа nudel-map.pages.dev болон утасны апп дээр гарна." }),
        h("pre", { class: "dialog-code", text: commands }),
        h("div", { class: "dialog-actions" },
          h("button", { class: "btn btn-ghost", type: "button", text: "Хуулах", on: { click: () => { void navigator.clipboard?.writeText(commands); this.deps.toasts.show("Командууд хуулагдлаа."); } } }),
          h("button", { class: "btn btn-primary", type: "submit", value: "ok", text: "Болсон", attrs: { autofocus: true } }),
        ),
      ),
    );
    dialog.setAttribute("aria-labelledby", "dialog-title");
    dialog.showModal();
  }
}
