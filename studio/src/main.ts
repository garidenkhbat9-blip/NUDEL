import "./styles/app.css";
import { createWorldMap, type MapStatus } from "./world/map-view";
import { autoPhase, type VisualMode } from "@nudel/map/environment-theme";
import { effectivePhase, formatCoords, headingDegrees, themeKey, type TimeChoice } from "./world/view-state";
import { EditorState, hiddenKey } from "./world/objects/editor-state";
import { ModelCache } from "./world/objects/asset-loader";
import { ObjectsLayer } from "./world/objects/objects-layer";
import { IndexedDbStorage, MemoryStorage, debouncedSaver, type WorldStorage } from "./world/objects/storage";
import { Library } from "./editor/library";
import { Inspector } from "./editor/inspector";
import { Toasts } from "./editor/feedback";
import { installInteractions } from "./editor/interactions";
import { ModulesTab } from "./editor/modules-tab";
import { RouteEditor } from "./editor/route-editor";
import { defaultModuleSettings, moduleById } from "./world/modules/registry";
import type { AssetMeta } from "./world/objects/model";
import { h } from "./editor/dom";
import { installCurrentLocation } from "@nudel/map/current-location";
import { Publisher } from "./editor/publish";
import { setMountainsDefault } from "@nudel/map/terrain/mountains";
import { confirmDialog } from "./editor/feedback";
import { ContentStore } from "./director/store";
import { Pages } from "./director/pages";
import { MissionMap } from "./director/mission-map";
import { MissionsPage } from "./director/pages/missions";
import { EventsPage } from "./director/pages/events";
import { RulesPage } from "./director/pages/rules";
import { EnvironmentPage } from "./director/pages/environment";
import { OverviewPage, rememberBackup } from "./director/pages/overview";
import { createBackup, readBackup, restoreBackup } from "./director/backup";
import { dateText } from "./director/ui";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ } };

// The address keeps the view (?time=night&style=neon) so a link opens the same look; storage remembers it.
const params = new URLSearchParams(location.search);
let time: TimeChoice = (["auto", "day", "night"] as const).find((v) => v === (params.get("time") ?? read("studio-time"))) ?? "auto";
// The NUDEL map has a single style (Neon) since Normal was removed; the Studio follows it.
const visual: VisualMode = "neon";

function syncUrl() {
  const next = new URLSearchParams(location.search);
  if (time === "auto") next.delete("time"); else next.set("time", time);
  next.delete("style");
  const query = next.toString();
  history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
}

const world = createWorldMap($("#map"), { visual, time });

/** Environment and Preview show the published default instead of the editor's own choice. */
let shownTime: TimeChoice | null = null;

function syncTheme() {
  world.setTheme(visual, shownTime ?? time);
  document.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.time === time)));
  $("#env-key").textContent = themeKey(visual, effectivePhase(shownTime ?? time, autoPhase));
  syncUrl();
}

document.querySelectorAll<HTMLButtonElement>("[data-time]").forEach((button) => button.addEventListener("click", () => {
  time = button.dataset.time as TimeChoice; write("studio-time", time); syncTheme();
}));
window.setInterval(() => { if ((shownTime ?? time) === "auto") syncTheme(); }, 60_000);

$("#zoom-in").addEventListener("click", () => world.zoomBy(1));
$("#zoom-out").addEventListener("click", () => world.zoomBy(-1));
$("#north").addEventListener("click", () => world.resetNorth());
$("#reset-view").addEventListener("click", () => world.resetView());
$("#retry").addEventListener("click", () => world.retry());

const STATUS_COPY: Record<MapStatus["kind"] | "webgl", { title: string; text: string; chip: string }> = {
  loading: { title: "Газрын зураг ачаалж байна…", text: "", chip: "Холбогдож байна…" },
  ready: { title: "", text: "", chip: "Шууд · NUDEL газрын зураг" },
  error: {
    title: "Газрын зургийг ачаалж чадсангүй",
    text: "Газрын зургийн хавтан ачаалж чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.",
    chip: "Холбогдоогүй",
  },
  webgl: {
    title: "Энэ хөтөч 3D зураг харуулж чадахгүй байна",
    text: "WebGL идэвхгүй байна. Chrome, Edge эсвэл Safari-ийн шинэ хувилбараар нээнэ үү.",
    chip: "WebGL алга",
  },
};

world.onStatus((status) => {
  const copy = STATUS_COPY[status.kind === "error" && status.reason === "webgl" ? "webgl" : status.kind];
  const state = $("#map-state");
  $("#viewport").dataset.kind = status.kind;
  state.dataset.kind = status.kind;
  $("#map-state-title").textContent = copy.title;
  $("#map-state-text").textContent = copy.text;
  $("#retry").hidden = !(status.kind === "error" && status.reason === "network");
  $("#source-chip").dataset.kind = status.kind;
  $("#source-text").textContent = copy.chip;
});

const decimal = (digits: number) => new Intl.NumberFormat("mn-MN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const d1 = decimal(1), d5 = decimal(5);

world.onCamera(({ lng, lat, zoom, pitch, bearing }) => {
  const heading = headingDegrees(bearing);
  $("#readout-coords").textContent = formatCoords(lng, lat);
  $("#readout-camera").textContent = `Z ${d1.format(zoom)} · ${Math.round(pitch)}° · ${heading}°`;
  $("#cam-lat").textContent = `${d5.format(lat)}°`;
  $("#cam-lng").textContent = `${d5.format(lng)}°`;
  $("#cam-zoom").textContent = d1.format(zoom);
  $("#cam-pitch").textContent = `${Math.round(pitch)}°`;
  $("#cam-heading").textContent = `${heading}°`;
  $<HTMLElement>("#north").style.setProperty("--heading", `${-bearing}deg`);
});

syncTheme();

// ---------------------------------------------------------------------------
// World editing: assets, placed objects, inspector, undo, saving
// ---------------------------------------------------------------------------

/** localStorage, or null where the browser blocks it. */
function browserStorage(): Storage | null { try { return localStorage; } catch { return null; } }

async function openStorage(): Promise<{ storage: WorldStorage; persistent: boolean }> {
  try {
    const storage = new IndexedDbStorage();
    await storage.loadDraft();
    return { storage, persistent: true };
  } catch (error) {
    console.warn("[Studio] IndexedDB unavailable, keeping the draft in memory only", error);
    return { storage: new MemoryStorage(), persistent: false };
  }
}

async function startEditor() {
  const toasts = new Toasts($("#toasts"));
  installLocate(toasts);
  const { storage, persistent } = await openStorage();
  const state = new EditorState(await storage.loadDraft());
  const cache = new ModelCache((id) => storage.getAssetFile(id));
  const layer = new ObjectsLayer(cache);
  const dialog = $<HTMLDialogElement>("#confirm-dialog");

  const saveState = $("#save-state");
  const SAVE_COPY = { saving: "Хадгалж байна…", saved: "Браузерт хадгалагдсан", error: "Хадгалж чадсангүй — дахин засахад дахин оролдоно" };
  const showSave = (s: keyof typeof SAVE_COPY) => { saveState.dataset.state = s; saveState.textContent = SAVE_COPY[s]; };
  if (!persistent) {
    saveState.dataset.state = "error";
    saveState.textContent = "Хадгалагдахгүй (хувийн цонх?)";
  }
  const saver = debouncedSaver((draft) => storage.saveDraft(draft), (s) => { if (persistent) showSave(s); });
  window.addEventListener("pagehide", () => { void saver.flush(); });

  const remove = (id: string) => {
    const removed = state.remove(id);
    if (removed) toasts.show(`«${removed.name}» устгагдлаа.`, { action: { label: "Буцаах", run: () => state.undo() } });
  };

  const place = (asset: AssetMeta, at: { lng: number; lat: number }) => {
    const def = moduleById(asset.id);
    state.add(asset, at, def ? { module: defaultModuleSettings(def) } : {});
  };
  const placeAtCenter = (asset: AssetMeta) => {
    const center = world.current()?.getCenter() ?? { lng: 106.9176, lat: 47.9189 };
    place(asset, { lng: center.lng, lat: center.lat });
  };
  const modulesTab = new ModulesTab($("#module-list"), placeAtCenter);
  const library = new Library({
    storage, cache, state, toasts, dialog, placeAtCenter,
    builtIn: () => modulesTab.assets(),
    onTab: (tab) => { if (tab === "modules") void modulesTab.generateThumbnails(); },
  });
  layer.onModuleSize = (assetId, size) => modulesTab.rememberSize(assetId, size);
  const routes = new RouteEditor(state, toasts);
  const content = new ContentStore(browserStorage());
  const publisher = new Publisher({ state, storage, content, toasts, dialog, onPublished: () => { showPublishState(); if (pages.current === "overview") void overview.show(); } }, $("#publish"), $("#publish-note"));
  let publishTimer: number | undefined;
  const showPublishState = () => {
    const { dirty } = publisher.status();
    $("#publish-state").textContent = dirty ? "Draft" : "Published";
    $("#publish-state").title = dirty ? "Publish хийгээгүй өөрчлөлт байна" : "Бүх өөрчлөлт publish хийгдсэн";
  };
  routes.onChange(() => layer.setRouteEditing(routes.editing !== null));
  const inspector = new Inspector({
    root: $("#object-panel"), empty: $("#inspector-empty"), state,
    assetOf: (id) => library.asset(id),
    actions: { duplicate: (id) => state.duplicate(id), remove },
    runtimeOf: (id) => layer.runtime(id),
    baseSizeOf: (id) => layer.baseSize(id),
    routes,
  });
  layer.onBuilt = (id) => { if (id === state.selectedId) inspector.refresh(); };

  const undo = $<HTMLButtonElement>("#undo");
  const redo = $<HTMLButtonElement>("#redo");
  undo.addEventListener("click", () => state.undo());
  redo.addEventListener("click", () => state.redo());

  layer.onModelError = (object) => {
    toasts.show(`«${object.name}»-ийн загварыг ачаалж чадсангүй. Asset-ийг Library-гаас устгаад дахин оруулна уу.`, { tone: "error", ms: 9000 });
  };

  // "Replace building" tool: hide NUDEL buildings so your own can stand in their place.
  let buildingToolOn = false;
  const buildingTool = $<HTMLButtonElement>("#building-tool");
  const setBuildingTool = (on: boolean) => {
    buildingToolOn = on;
    buildingTool.setAttribute("aria-pressed", String(on));
    $("#building-hint").hidden = !on;
    if (on) { $("#viewport").dataset.tool = "building"; state.select(null); }
    else { delete $("#viewport").dataset.tool; world.highlightBuilding(null); }
  };
  buildingTool.addEventListener("click", () => setBuildingTool(!buildingToolOn));
  const metresFmt = new Intl.NumberFormat("mn-MN", { maximumFractionDigits: 0 });
  const renderHidden = () => {
    const list = state.hiddenBuildings;
    $("#hidden-buildings").hidden = list.length === 0;
    $("#hidden-list").replaceChildren(...list.map((b, i) => h("li", { class: "hidden-row" },
      h("span", { class: "object-name", text: `Барилга ${i + 1} · ${metresFmt.format(b.height)} м` }),
      h("button", { class: "btn-small", type: "button", text: "Олох", attrs: { "aria-label": `Барилга ${i + 1}-ийг газрын зураг дээр олох` },
        on: { click: () => world.current()?.flyTo({ center: [b.lng, b.lat], zoom: Math.max(17, world.current()!.getZoom()) }) } }),
      h("button", { class: "btn-small", type: "button", text: "Харуулах", attrs: { "aria-label": `Барилга ${i + 1}-ийг буцааж харуулах` },
        on: { click: () => state.showBuilding(hiddenKey(b)) } }),
    )));
  };
  $("#show-all-buildings").addEventListener("click", () => {
    const n = state.hiddenBuildings.length;
    state.showAllBuildings();
    toasts.show(`${n} барилга буцаж харагдлаа.`, { action: { label: "Буцаах", run: () => state.undo() } });
  });

  state.onChange((reason) => {
    layer.sync(state.objects, state.selectedId);
    world.setHiddenBuildings(state.hiddenBuildings);
    renderHidden();
    undo.disabled = !state.canUndo;
    redo.disabled = !state.canRedo;
    if (reason === "objects") { saver.schedule(state.snapshot); clearTimeout(publishTimer); publishTimer = window.setTimeout(showPublishState, 400); }
  });

  // The other pages: missions, events, rules and the map's default look (src/director).
  const missionMap = new MissionMap((points) => missions.setPoints(points));
  const missions = new MissionsPage($("#page-missions"), { store: content, map: missionMap, toasts });
  const events = new EventsPage($("#page-events"), { store: content, toasts });
  const rules = new RulesPage($("#page-rules"), { store: content, toasts });
  const night = () => effectivePhase(shownTime ?? time, autoPhase) === "night";
  const environment = new EnvironmentPage($("#page-environment"), {
    store: content,
    preview: (e) => { shownTime = e.time; syncTheme(); setMountainsDefault(world.current(), e.mountains, night()); },
  });
  const overview = new OverviewPage($("#page-overview"), {
    store: content, state, storage,
    go: (page, id) => { pages.go(page); if (page === "missions") missions.edit(id ?? null); if (page === "events" && id) events.edit(id); },
    publishState: () => publisher.status(),
    backup: () => void saveBackup(), restore: (file) => void loadBackup(file),
  });
  content.onChange(() => {
    showPublishState();
    if (content.failed) { saveState.dataset.state = "error"; saveState.textContent = "Хадгалж чадсангүй — браузерын санах ой дүүрсэн байж магадгүй"; }
    else if (persistent) showSave("saved");
  });

  const pages = new Pages((page, from) => {
    if (from === "editor") { state.select(null); setBuildingTool(false); }
    if (from === "missions") missions.hide();
    if (from === "environment") { shownTime = null; syncTheme(); }
    if (page === "missions") missions.show();
    if (page === "events") events.show();
    if (page === "rules") rules.show();
    if (page === "environment") environment.show();
    if (page === "overview") void overview.show();
    world.current()?.resize();
  });

  // Preview: the live draft map at a phone's size, to look at only.
  let previewing = false;
  let pageBefore: typeof pages.current = "editor";
  const setPreview = (on: boolean) => {
    if (on === previewing) return;
    if (on) { pageBefore = pages.current; if ($(".workspace").hidden) pages.go("editor"); state.select(null); setBuildingTool(false); missions.hide(); }
    previewing = on;
    document.body.classList.toggle("is-preview", on);
    $("#preview-bar").hidden = !on;
    shownTime = on || pages.current === "environment" ? content.content.environment.time : null;
    syncTheme();
    world.current()?.resize();
    if (!on) { if (pages.current === "missions") missions.show(); pages.go(pageBefore); }
    $(on ? "#preview-close" : "#preview").focus();
  };
  $("#preview").addEventListener("click", () => setPreview(true));
  $("#preview-close").addEventListener("click", () => setPreview(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && previewing && !dialog.open) setPreview(false); });

  const saveBackup = async () => {
    try {
      await saver.flush();
      const now = new Date();
      const { file, missing } = await createBackup(storage, content.content, now);
      const link = h("a", { href: URL.createObjectURL(file), download: `nudel-studio-${dateText(now.getTime()).slice(0, 10).replace(/\./g, "-")}.nudel` });
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      rememberBackup(now.getTime());
      toasts.show(missing.length ? `Нөөц татагдлаа. ${missing.length} загварын файл алга байсан тул ороогүй: ${missing.join(", ")}.` : "Нөөц файл татагдлаа. Google Drive эсвэл өөр дискэнд хуулж хадгалаарай.", { ms: 9000, tone: missing.length ? "error" : "info" });
      void overview.show();
    } catch (error) { toasts.show(`Нөөцөлж чадсангүй: ${error instanceof Error ? error.message : String(error)}`, { tone: "error", ms: 9000 }); }
  };
  const loadBackup = async (file: File) => {
    try {
      const backup = await readBackup(file);
      const ok = await confirmDialog(dialog, {
        title: "Нөөцөөс сэргээх үү?",
        body: `${dateText(Date.parse(backup.savedAt))}-ны нөөц: ${backup.draft.objects.length} объект, ${backup.assets.length} 3D загвар, ${backup.content.missions.length} даалгавар, ${backup.content.events.length} эвент. Энэ браузерт байгаа одоогийн ажил бүгд солигдоно, буцаах боломжгүй.`,
        confirm: "Солиод сэргээх",
      });
      if (!ok) return;
      await saver.flush();
      await restoreBackup(storage, backup);
      content.set(backup.content);
      location.reload();
    } catch (error) { toasts.show(error instanceof Error ? error.message : String(error), { tone: "error", ms: 9000 }); }
  };
  pages.start();
  showPublishState();

  // Library panel open/closed (remembered); closed by default on narrow screens.
  const libraryPanel = $("#library");
  const toggle = $<HTMLButtonElement>("#library-toggle");
  const setLibrary = (open: boolean) => {
    libraryPanel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    write("studio-library", open ? "open" : "closed");
  };
  setLibrary(read("studio-library") ? read("studio-library") === "open" : window.innerWidth > 1100);
  toggle.addEventListener("click", () => {
    // From another page the button brings the Library itself.
    const open = pages.current !== "editor" || libraryPanel.hidden === true;
    pages.go("editor");
    setLibrary(open);
    if (open) $("#tab-assets").focus();
  });

  // Placed objects join the map together with the city, not before it: added once the map's own
  // buildings are on screen (the first "ready"), so a reload never shows them floating alone.
  let objectsShown = false;
  const showObjects = () => { if (objectsShown) return; objectsShown = true; world.addOverlay(layer); };
  world.onStatus((status) => {
    const m = world.current();
    if (status.kind !== "ready" || objectsShown || !m) return;
    // Wait for the city tiles of this view (at most a few seconds on a slow connection).
    const cityLoaded = () => { try { return m.isSourceLoaded("openmaptiles"); } catch { return true; } };
    const check = () => { if (cityLoaded()) showObjects(); else m.once("sourcedata", check); };
    check();
    window.setTimeout(showObjects, 6000);
  });
  // Development aid: inspect the editor from the browser console (not in production builds).
  if (import.meta.env.DEV) Object.assign(window, { studio: { world, state, layer, library } });
  let uninstall: (() => void) | undefined;
  world.onMapCreated((map) => {
    routes.attach(map);
    missionMap.attach(map);
    setMountainsDefault(map, content.content.environment.mountains, false);
    uninstall?.();
    uninstall = installInteractions(map, {
      viewport: $("#viewport"), state, layer,
      assetOf: (id) => library.asset(id),
      place,
      remove,
      dialogOpen: () => dialog.open,
      editing: () => pages.current === "editor" && !previewing,
      routeEditing: () => routes.editing !== null,
      buildingTool: {
        active: () => buildingToolOn,
        exit: () => setBuildingTool(false),
        at: (x, y) => world.buildingAt(x, y),
        highlight: (building) => world.highlightBuilding(building),
        hide: (picked) => {
          const b = picked.footprint ? world.wholeBuilding({ ...picked, footprint: picked.footprint }) : picked;
          state.hideBuilding(b);
          toasts.show(`Барилга нуугдлаа (${metresFmt.format(b.height)} м). Барилгаа тавиад сонгоод Inspector-ын «Барилгын оронд тавих» → «Яг тааруулах» дарна уу.`,
            { action: { label: "Буцаах", run: () => state.undo() } });
        },
      },
    });
  });

  await library.load();
  layer.sync(state.objects, state.selectedId);
  // Scheduled objects come and go with the clock: check every 30 s.
  window.setInterval(() => layer.sync(state.objects, state.selectedId), 30_000);
  world.setHiddenBuildings(state.hiddenBuildings);
  renderHidden();
}

void startEditor();

/** The map app's own current-location pin, started from the Locate button (asks permission then). */
function installLocate(toasts: Toasts) {
  const COPY: Record<string, string> = {
    "GPS accuracy is low": "Байршлын нарийвчлал хангалтгүй (50 м-ээс муу) тул pin гарахгүй. Компьютер ихэвчлэн Wi-Fi-аар ойролцоо тооцдог; утсан дээр GPS-ээр нарийн гарна.",
    "Location unavailable": "Байршил олдоогүй байна. Браузерт байршлын зөвшөөрөл өгсөн эсэхээ шалгаад хэсэг хүлээнэ үү.",
  };
  let recenter: (() => void) | undefined;
  let installedOn: unknown;
  $("#locate").addEventListener("click", () => {
    const map = world.current();
    if (!map) return;
    if (!("geolocation" in navigator)) { toasts.show("Энэ браузер байршил тодорхойлж чадахгүй.", { tone: "error" }); return; }
    if (recenter && installedOn === map) { recenter(); return; }
    installedOn = map;
    toasts.show("Байршлыг тодорхойлж байна… Браузер зөвшөөрөл асуувал «Allow» дарна уу.");
    recenter = installCurrentLocation(map, (message) => toasts.show(COPY[message] ?? message), { zoom: 16.5, pitch: 55, bearing: 0 });
  });
}
