import { h } from "../../editor/dom";
import type { EditorState } from "../../world/objects/editor-state";
import type { WorldStorage } from "../../world/objects/storage";
import { RUNNERS, eventStatus, lastUnlock, missionProblem, problems, type PageId, type Problem } from "../content";
import type { ContentStore } from "../store";
import { dateText, km } from "../ui";
import { eventSummary } from "./events";

const WEEK = 7 * 86_400_000;
const LAST_BACKUP = "studio-last-backup";
export const lastBackup = () => Number(localStorage.getItem(LAST_BACKUP)) || 0;
export const rememberBackup = (now: number) => localStorage.setItem(LAST_BACKUP, String(now));

interface Deps {
  store: ContentStore; state: EditorState; storage: WorldStorage;
  go: (page: PageId, id?: string) => void;
  publishState: () => { last: number | null; dirty: boolean };
  backup: () => void; restore: (file: File) => void;
}

/** Overview: what is live, what is waiting to be published and what needs attention. */
export class OverviewPage {
  private readonly body = h("div", { class: "overview" });
  private readonly d: Deps;
  constructor(root: HTMLElement, d: Deps) {
    this.d = d;
    root.replaceChildren(h("div", { class: "page-head" }, h("h2", { text: "Ерөнхий байдал" })), this.body);
  }

  async show(): Promise<void> {
    const { store, state, storage, go } = this.d;
    const c = store.content, now = Date.now(), pub = this.d.publishState(), saved = lastBackup();
    const assets = await storage.listAssets();
    const have = new Set(assets.map((a) => a.id));
    const missing = state.objects.filter((o) => !o.assetId.startsWith("module:") && !have.has(o.assetId));
    const todo: Problem[] = [
      ...problems(c),
      ...(missing.length ? [{ page: "editor" as const, text: `${missing.length} объектын 3D загвар Library-д алга: publish-д орохгүй` }] : []),
      ...c.events.filter((e) => eventStatus(e, now) === "over").map((e) => ({ page: "events" as const, id: e.id, text: `«${e.name || "Нэргүй эвент"}» дууссан: устгах эсвэл огноог нь шинэчлэх` })),
    ];
    const events = c.events.filter((e) => ["live", "soon"].includes(eventStatus(e, now))).sort((a, b) => a.startsAt - b.startsAt);
    const ready = c.missions.filter((m) => m.enabled && !missionProblem(m)).length;
    const free = RUNNERS.filter((r) => c.rules[r.id][0] === 0).length;

    const row = (label: string, value: string, page: PageId) => h("li", {}, h("button", { class: "stat-row", type: "button", on: { click: () => go(page) } },
      h("span", { text: label }), h("strong", { text: value })));
    const file = h("input", { class: "visually-hidden", type: "file", accept: ".nudel", id: "restore-file" });
    file.addEventListener("change", () => { const f = file.files?.[0]; file.value = ""; if (f) this.d.restore(f); });

    this.body.replaceChildren(
      h("section", { class: `banner ${pub.dirty ? "banner-wait" : ""}` },
        h("div", {}, h("h3", { text: pub.dirty ? "Publish хийгээгүй өөрчлөлт байна" : "Бүх өөрчлөлт publish хийгдсэн" }),
          h("p", { text: pub.last ? `Сүүлд ${dateText(pub.last)}-д publish хийсэн. Push хийсний дараа апп дээр гарна.` : "Энэ браузераас publish хийж байгаагүй." }))),
      h("div", { class: "overview-column" },
        h("section", { class: "panel-block" }, h("h3", { text: "Анхаарах зүйл" }),
        todo.length
          ? h("ul", { class: "entry-list" }, ...todo.map((p) => h("li", {}, h("button", { class: "entry entry-warn", type: "button", on: { click: () => go(p.page, p.id) } }, h("span", { class: "entry-title", text: p.text })))))
          : h("p", { class: "empty-note", text: "Дутуу, алдаатай зүйл алга." })),
        h("section", { class: "panel-block" }, h("h3", { text: "Одоогийн ба дараагийн эвент" }),
        events.length
          ? h("ul", { class: "entry-list" }, ...events.map((e) => h("li", {}, h("button", { class: "entry", type: "button", on: { click: () => go("events", e.id) } },
            h("span", { class: "entry-title", text: e.name || "Нэргүй эвент" }),
            h("span", { class: "entry-text", text: [eventStatus(e, now) === "live" ? `${dateText(e.endsAt)} хүртэл` : `${dateText(e.startsAt)}-с`, eventSummary(e)].filter(Boolean).join(" · ") }),
            h("span", { class: `chip ${eventStatus(e, now) === "live" ? "chip-on" : "chip-soon"}`, text: eventStatus(e, now) === "live" ? "Явагдаж байна" : "Удахгүй" })))))
          : h("p", { class: "empty-note", text: "Төлөвлөсөн эвент алга." })),
        h("section", { class: "panel-block" }, h("h3", { text: "Апп дээр юу ажиллаж байна" }),
        h("p", { class: "field-note", text: "Газрын зураг уншдаг: объект, нуусан барилга, орчны тохиргоо." }),
        h("p", { class: "field-note", text: "Апп хараахан уншдаггүй: дүр нээх дүрэм, даалгавар, эвент. Publish хийхэд бичигдэнэ, апп-ын хэсгийг холбосны дараа ажиллана." }))),
      h("div", { class: "overview-column" },
        h("section", { class: "panel-block" }, h("h3", { text: "Ертөнц ба тоглоом" }),
        h("ul", { class: "stat-list" },
          row("Байрлуулсан объект", String(state.objects.length), "editor"),
          row("Нуусан барилга", String(state.hiddenBuildings.length), "editor"),
          row("3D загвар", String(assets.length), "editor"),
          row("Бэлэн даалгавар", `${ready} / ${c.missions.length}`, "missions"),
          row("Эхнээсээ нээлттэй дүр", `${free} / ${RUNNERS.length}`, "rules"),
          row("Сүүлийн дүр нээгдэх", km(lastUnlock(c.rules)), "rules"))),
        h("section", { class: "panel-block" }, h("h3", { text: "Нөөц" }),
        h("p", { class: `field-note ${now - saved > WEEK ? "is-warn" : ""}`, text: `Бүх ажил зөвхөн энэ браузерт хадгалагддаг. ${saved ? `Сүүлд ${dateText(saved)}-д нөөцөлсөн.` : "Нэг ч удаа нөөцлөөгүй байна."}` }),
        h("div", { class: "block-actions" },
          h("button", { class: "btn btn-primary", type: "button", text: "Файлд нөөцлөх", on: { click: () => this.d.backup() } }),
          file, h("button", { class: "btn btn-ghost", type: "button", text: "Файлаас сэргээх", on: { click: () => file.click() } })))),
    );
  }
}
