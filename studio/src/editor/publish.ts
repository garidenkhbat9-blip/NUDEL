import type { EditorState } from "../world/objects/editor-state";
import type { WorldStorage } from "../world/objects/storage";
import type { ContentStore } from "../director/store";
import { problems, publishedContent } from "../director/content";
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
/** What was published last, as a short print, to tell whether anything changed since. */
const PRINT = "studio-published-print";
function print(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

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
  private readonly deps: { state: EditorState; storage: WorldStorage; content: ContentStore; toasts: Toasts; dialog: HTMLDialogElement; onPublished: () => void };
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

  private print(): string { return print([this.deps.state.snapshot, this.deps.content.content]); }
  /** When it was last published from this browser, and whether anything changed since. */
  status(): { last: number | null; dirty: boolean } {
    const last = Date.parse(localStorage.getItem(LAST) ?? "");
    return { last: Number.isFinite(last) ? last : null, dirty: localStorage.getItem(PRINT) !== this.print() };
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
      body: "Дараагийн цонхны дээд талын хаягийн мөрөнд NUDEL хавтасныхаа бүтэн хаягийг бичээд Enter дарна уу (жишээ нь C:\\Users\\DELL\\Documents\\NUDEL — дотор нь map, studio хавтас харагдана). Тэгээд «Select Folder», дараа нь Chrome-ийн «Edit files» дээр дарна. Нэг удаа сонгоход дараа нь санана.",
      confirm: "Хавтас сонгох", tone: "primary",
    });
    if (!ok) return null;
    try {
      root = await picker({ id: "nudel-project", mode: "readwrite" });
    } catch (error) {
      // Closed the picker, or said no to "Edit files": say so instead of stopping silently.
      const aborted = error instanceof DOMException && error.name === "AbortError";
      await this.explain("Хавтас сонгогдсонгүй",
        aborted
          ? "Хавтас сонгох цонх, эсвэл Chrome-ийн «Edit files» асуулт хаагдсан тул Publish зогслоо. Дахин Publish дарж, NUDEL хавтсаа сонгоод «Edit files» дээр дарна уу."
          : `Chrome энэ хавтсыг сонгохыг зөвшөөрсөнгүй (${error instanceof Error ? error.message : String(error)}). NUDEL хавтсаа шууд сонгоно уу.`);
      return null;
    }
    const map = await mapFolder(root);
    if (!map) {
      await this.explain("Буруу хавтас сонгогдлоо",
        `Сонгосон «${root.name}» хавтас дотор map хавтас (package.json-тэй) алга. OneDrive-ийн Documents биш, NUDEL хавтсаа сонгоно уу: хаягийн мөрөнд бүтэн хаягийг (жишээ нь C:\\Users\\DELL\\Documents\\NUDEL) бичээд Enter дарна.`);
      return null;
    }
    await saveFolder(root);
    return { root, map };
  }

  async publish(): Promise<void> {
    if (this.busy) return;
    const { state, storage, toasts, dialog } = this.deps;
    const draft = this.deps.content.content;
    const unfinished = problems(draft);
    const noFree = unfinished.find((p) => p.page === "rules");
    if (noFree) { await this.explain("Publish хийх боломжгүй", `${noFree.text} (World Rules).`); return; }
    const content = publishedContent(draft, new Date());
    const printed = this.print();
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
      body: `${world.objects.length} объект, ${world.hidden.length} нуусан барилга, ${files.length} 3D загвар (${mb(total)}), ${content.missions.length} даалгавар, ${content.events.length} эвент, дүр нээх дүрэм NUDEL\\map\\public\\${PUBLISHED_DIR} хавтсанд бичигдэнэ. Өмнөх publish-ийг солино. Push хийсний дараа газрын зураг болон апп дээр гарна.${unfinished.length ? ` Дутуу тул орохгүй: ${unfinished.map((p) => p.text).join("; ")}.` : ""}`,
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
      await writeFile(dir, "content.json", JSON.stringify(content, null, 1));
      // world.json last: the map never sees a world whose models are not written yet.
      await writeFile(dir, "world.json", JSON.stringify(world, null, 1));
      localStorage.setItem(LAST, world.publishedAt);
      localStorage.setItem(PRINT, printed);
      this.showLast();
      this.deps.onPublished();
      this.done(target.root.name === "map" ? "NUDEL" : target.root.name);
    } catch (error) {
      console.error("[Studio] publish failed", error);
      await this.explain("Publish амжилтгүй", `Хавтас руу бичиж чадсангүй: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.busy = false;
      this.button.disabled = false;
      this.button.textContent = label;
    }
  }

  /** A problem the admin must see (a toast is too easy to miss here). */
  private async explain(title: string, body: string): Promise<void> {
    await confirmDialog(this.deps.dialog, { title, body, confirm: "Ойлголоо", tone: "primary" });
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
