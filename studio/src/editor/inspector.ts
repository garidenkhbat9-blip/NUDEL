import { hiddenKey, type EditorState, type HiddenBuilding, type ObjectPatch } from "../world/objects/editor-state";
import { fitToBuilding, type FitMode } from "../world/objects/fit-building";
import { describeSchedule, describeShow, type Schedule } from "../world/objects/schedule";
import { placedSize, resizeTo, type AssetMeta, type PlacedObject } from "../world/objects/model";
import { fmt, h, icon } from "./dom";
import type { RouteEditor } from "./route-editor";
import { ATMOSPHERE_LABEL, defaultModuleSettings, isModuleAsset, moduleById, type AtmosphereChoice, type ModuleRuntime } from "../world/modules/registry";

type NumberKey = "lat" | "lng" | "altitude" | "heading" | "pitch" | "roll" | "scale";
interface FieldSpec { key: NumberKey; label: string; unit?: string; step: number; digits: number; min?: number; max?: number }

const GROUPS: { title: string; fields: FieldSpec[] }[] = [
  { title: "Байрлал", fields: [
    { key: "lat", label: "Өргөрөг", unit: "°", step: 0.00001, digits: 6, min: -85, max: 85 },
    { key: "lng", label: "Уртраг", unit: "°", step: 0.00001, digits: 6, min: -180, max: 180 },
    { key: "altitude", label: "Газраас дээш", unit: "м", step: 1, digits: 2, min: -50, max: 5000 },
  ] },
  { title: "Эргэлт", fields: [
    { key: "heading", label: "Чиглэл", unit: "°", step: 15, digits: 1 },
    { key: "pitch", label: "Хазайлт", unit: "°", step: 5, digits: 1 },
    { key: "roll", label: "Хөрвөлт", unit: "°", step: 5, digits: 1 },
  ] },
];
const SCALE_FIELD: FieldSpec = { key: "scale", label: "Масштаб", unit: "×", step: 0.1, digits: 3, min: 0.01, max: 1000 };
const AXES = [["Өргөн", 0], ["Өндөр", 1], ["Урт", 2]] as const;

const round = (v: number, digits: number) => String(Math.round(v * 10 ** digits) / 10 ** digits);

/** The right-hand Inspector for the selected object. Edits commit on Enter, blur or arrow steps. */
export class Inspector {
  private readonly root: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly state: EditorState;
  private readonly assetOf: (id: string) => AssetMeta | undefined;
  private readonly actions: { duplicate: (id: string) => void; remove: (id: string) => void };
  private readonly runtimeOf: (id: string) => ModuleRuntime | undefined;
  private readonly baseSizeOf: (id: string) => [number, number, number] | undefined;
  private readonly routes: RouteEditor;
  private routeSection?: HTMLElement;
  private sizeInputs: HTMLInputElement[] = [];
  private lockInput?: HTMLInputElement;
  private locked = (() => { try { return localStorage.getItem("studio-size-lock") !== "off"; } catch { return true; } })();
  private moduleInputs: { atmosphere?: HTMLSelectElement; preset?: HTMLSelectElement; speed?: HTMLInputElement; speedOut?: HTMLOutputElement } = {};
  private renderedId: string | null = null;
  private inputs = new Map<NumberKey | "name" | "visible", HTMLInputElement>();
  private sizeText?: HTMLElement;
  private fitBox?: HTMLElement;
  private lockInput2?: HTMLInputElement;
  private scheduleOn?: HTMLInputElement;
  private scheduleFrom?: HTMLInputElement;
  private scheduleTo?: HTMLInputElement;
  private scheduleNote?: HTMLElement;
  private scheduleEvery?: HTMLSelectElement;
  private scheduleEveryField?: HTMLElement;
  private scheduleFromLabel?: HTMLElement;
  private scheduleToLabel?: HTMLElement;
  private scheduleHelp?: HTMLElement;
  private lockNote?: HTMLElement;
  private fitSignature = "";

  constructor(opts: {
    root: HTMLElement; empty: HTMLElement; state: EditorState;
    assetOf: (id: string) => AssetMeta | undefined;
    actions: { duplicate: (id: string) => void; remove: (id: string) => void };
    runtimeOf: (id: string) => ModuleRuntime | undefined;
    baseSizeOf: (id: string) => [number, number, number] | undefined;
    routes: RouteEditor;
  }) {
    ({ root: this.root, empty: this.empty, state: this.state, assetOf: this.assetOf, actions: this.actions, runtimeOf: this.runtimeOf, baseSizeOf: this.baseSizeOf, routes: this.routes } = opts);
    this.routes.onChange(() => { const o = this.state.selected; if (o) this.renderRoute(o); });
    this.state.onChange(() => this.refresh());
  }

  /** Re-renders when the selection changes; otherwise only updates values (keeps focus and typing). */
  refresh(): void {
    const object = this.state.selected;
    if (!object) {
      this.renderedId = null;
      this.root.hidden = true;
      this.root.replaceChildren();
      this.empty.hidden = false;
      return;
    }
    if (object.id !== this.renderedId) this.build(object);
    this.fill(object);
  }

  private commit(patch: ObjectPatch): void {
    const id = this.state.selectedId;
    if (id) this.state.update(id, patch);
  }

  private build(object: PlacedObject): void {
    this.renderedId = object.id;
    this.routeSection = undefined;
    this.inputs.clear();
    this.empty.hidden = true;
    this.root.hidden = false;
    const asset = this.assetOf(object.assetId);
    const name = h("input", {
      class: "field-input", id: "f-name", type: "text",
      attrs: { name: "object-name", autocomplete: "off", spellcheck: "false", maxlength: 80 },
      on: { change: (e) => this.commit({ name: (e.target as HTMLInputElement).value }) },
    });
    this.inputs.set("name", name);
    const visible = h("input", {
      type: "checkbox", id: "f-visible", attrs: { name: "visible" },
      on: { change: (e) => this.commit({ visible: (e.target as HTMLInputElement).checked }) },
    });
    this.inputs.set("visible", visible);
    this.sizeText = h("p", { class: "field-note" });
    const moduleSection = this.moduleSection(object);

    this.root.replaceChildren(
      h("section", { class: "panel-section object-head" },
        asset?.thumbnail
          ? h("img", { class: "object-head-thumb", src: asset.thumbnail, alt: "", width: 56, height: 56 })
          : h("span", { class: "object-head-thumb" }, icon("cube")),
        h("div", { class: "object-head-text" },
          h("label", { class: "field-label", id: "f-name-label", attrs: { for: "f-name" }, text: "Нэр" }),
          name,
          h("p", { class: "field-note", text: isModuleAsset(object.assetId) ? `Модуль: ${asset?.name ?? ""}` : asset ? `Asset: ${asset.name}` : "Asset олдсонгүй" }),
        ),
      ),
      this.lockSection(),
      this.scheduleSection(),
      ...(moduleSection ? [moduleSection] : []),
      ...(this.routes.spec(object) ? [this.routeSection = h("section", { class: "panel-section route-section", attrs: { "aria-labelledby": "route-title" } })] : []),
      ...GROUPS.map((group) => h("section", { class: "panel-section" },
        h("h3", { class: "section-title", text: group.title }),
        h("div", { class: "field-grid" }, ...group.fields.map((f) => this.numberField(f))),
      )),
      this.sizeSection(),
      this.fitSection(),
      h("section", { class: "panel-section" },
        h("label", { class: "check-row", attrs: { for: "f-visible" } }, visible, h("span", { text: "Газрын зураг дээр харагдана" })),
      ),
      h("section", { class: "panel-section panel-actions" },
        h("button", { class: "btn btn-ghost", type: "button", on: { click: () => this.actions.duplicate(object.id) } },
          icon("copy"), h("span", { text: "Хуулбарлах" })),
        h("button", { class: "btn btn-ghost danger", type: "button", attrs: { "data-action": "remove" }, on: { click: () => this.actions.remove(object.id) } },
          icon("trash"), h("span", { text: "Устгах" })),
      ),
      h("section", { class: "panel-section shortcuts", attrs: { "aria-labelledby": "shortcuts-title" } },
        h("h3", { class: "section-title", id: "shortcuts-title", text: "Товчлол" }),
        h("dl", { class: "props" },
          ...[
            ["Чирэх", "Зөөх"], ["Shift + чирэх", "Газраас дээш өргөх"], ["Цагаан бөмбөлөг", "Чирж томруулах"], ["Ногоон бөмбөлөг", "Чирж эргүүлэх (Shift: 15°)"],
            ["+ / −", "10% томруулах"], ["Сум", "1 м зөөх (Shift: 10 м)"],
            ["PgUp / PgDn", "Газраас дээш ±1 м"], ["Q / E", "15° эргүүлэх"], ["Ctrl + D", "Хуулбарлах"],
            ["Delete", "Устгах"], ["Ctrl + Z", "Буцаах"], ["Esc", "Сонголт цуцлах"],
          ].map(([k, v]) => h("div", {}, h("dt", {}, h("kbd", { text: k })), h("dd", { text: v }))),
        ),
      ),
    );
  }

  /** Route: edit toggle, back to original, and the point list with heights. Re-rendered on each change. */
  private renderRoute(object: PlacedObject): void {
    const section = this.routeSection;
    const spec = this.routes.spec(object);
    if (!section || !spec) return;
    // Never rebuild under the admin's fingers while they type a height; otherwise rebuild and keep focus.
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && section.contains(active)) return;
    const focusKey = active instanceof HTMLElement && section.contains(active)
      ? active.getAttribute("aria-label") ?? active.textContent : null;
    const streets = this.routes.streetMode(object);
    const points = this.routes.controls(object);
    const min = streets ? 2 : spec.min;
    const editing = this.routes.editing === object.id;
    const hint = spec.kind === "stations"
      ? "Буудлуудыг газрын зураг дээр чирж зөөнө. Газрын зураг дээр дарахад шинэ буудал нэмэгдэнэ. 3 ба түүнээс дээш буудал тойрог болж трамвай ажиллана."
      : spec.kind === "flight"
        ? "Цэгүүдийг чирж нислэгийн замыг өөрчилнө. Газрын зураг дээр дарахад дамжих цэг нэмэгдэнэ. ◎ — хөлөг зогсож хөвөөд скан хийх төгсгөлийн цэг."
        : streets
          ? "Хэдхэн цэг тавихад хангалттай: робот тэдгээрийн хооронд гудамжаар хамгийн дөт замаар явж, эхний цэг рүүгээ буцна. Цэгийг хотын аль ч хэсэгт чирж болно (холын цэгт газрын зургийг жижигрүүлээд чирнэ). Газрын зураг дээр дарахад шинэ цэг нэмэгдэнэ."
          : "Цэгүүдийг чирж роботын алхах тойргийг өөрчилнө. Газрын зураг дээр дарахад шинэ цэг нэмэгдэнэ.";
    section.replaceChildren(...([
      h("h3", { class: "section-title", id: "route-title", text: "Маршрут" }),
      h("div", { class: "route-actions" },
        h("button", {
          class: editing ? "btn btn-primary" : "btn btn-ghost", type: "button", attrs: { "aria-pressed": String(editing) },
          text: editing ? "Засаж дуусгах" : "Маршрут засах",
          on: { click: () => this.routes.toggle(object.id) },
        }),
        h("button", {
          class: "btn btn-ghost", type: "button", text: "Анхны маршрут", disabled: !object.module?.route && !object.module?.waypoints,
          on: { click: () => this.routes.reset(object) },
        }),
      ),
      spec.kind === "loop" && h("label", { class: "check-row", attrs: { for: "f-streets" } },
        h("input", { type: "checkbox", id: "f-streets", attrs: { name: "streets" }, checked: streets,
          on: { change: (e) => this.routes.setStreets(object, (e.target as HTMLInputElement).checked) } }),
        h("span", { text: "Гудамжаар явах — байшин, мод дундуур гарахгүй" })),
      spec.kind === "flight" && h("button", {
        class: "btn btn-ghost", type: "button", text: "Хотыг тойрох нислэг — Сүхбаатарын хөшөөн дээр",
        on: { click: () => this.routes.cityTour(object) },
      }),
      spec.kind === "flight" && h("label", { class: "check-row", attrs: { for: "f-above" } },
        h("input", { type: "checkbox", id: "f-above", attrs: { name: "above-buildings" }, checked: this.routes.liftMode(object),
          on: { change: (e) => this.routes.setAboveBuildings(object, (e.target as HTMLInputElement).checked) } }),
        h("span", { text: "Барилгын дээгүүр нисэх — байшин нэвтлэхгүй" })),
      this.routes.busy && h("p", { class: "field-note", attrs: { role: "status" }, text: spec.kind === "flight" ? "Барилгын өндрийг шалгаж байна…" : "Гудамжаар зам тооцоолж байна…" }),
      editing && h("p", { class: "field-note", text: hint }),
      !points
        ? h("p", { class: "field-note", text: "Маршрут ачаалж байна…" })
        : h("ol", { class: "route-list" }, ...points.map((p, i) => h("li", { class: "route-row" },
          h("span", { class: "route-label", text: streets ? (i === 0 ? "Эхлэх цэг" : `Дайрах цэг ${i}`) : spec.pointLabel(i, points.length) }),
          spec.heights && h("label", { class: "visually-hidden", attrs: { for: `route-h-${i}` }, text: `${spec.pointLabel(i, points.length)}: өндөр (м)` }),
          spec.heights && h("input", {
            class: "field-input num route-height", id: `route-h-${i}`, type: "number", step: "1", value: String(p[1]),
            attrs: { name: `route-height-${i}`, inputmode: "decimal", autocomplete: "off", min: 0, title: "Өндөр (м)" },
            on: { change: (e) => this.routes.setHeight(object, i, Number((e.target as HTMLInputElement).value)) },
          }),
          spec.heights && h("span", { class: "route-unit", text: "м" }),
          h("button", {
            class: "icon-btn icon-btn-small danger", type: "button",
            attrs: { "aria-label": `${spec.pointLabel(i, points.length)}-ийг устгах`, title: "Цэг устгах" },
            disabled: points.length <= min,
            on: { click: () => this.routes.removePoint(object, i) },
          }, icon("trash")),
        ))),
      points && points.length <= min && !streets && h("p", { class: "field-note", text: spec.tooFew }),
    ].filter(Boolean) as Node[]));
    if (focusKey) {
      const again = [...section.querySelectorAll<HTMLElement>("button")]
        .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === focusKey && !(b as HTMLButtonElement).disabled);
      (again ?? section.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
    }
  }

  /** Width / height / depth in metres, a proportion lock and the uniform scale. */
  private sizeSection(): HTMLElement {
    this.sizeInputs = AXES.map(([label, axis]) => {
      const input = h("input", {
        class: "field-input num", id: `f-size-${axis}`, type: "number", step: "0.5",
        attrs: { name: `size-${axis}`, inputmode: "decimal", autocomplete: "off", min: 0.01 },
        on: { change: (e) => {
          const raw = (e.target as HTMLInputElement).value;
          const id = this.state.selectedId;
          const base = id ? this.baseSizeOf(id) : undefined;
          const o = this.state.selected;
          if (!o || !base || raw.trim() === "") { if (o) this.fill(o); return; }
          this.commit(resizeTo(base, o, axis, Number(raw), this.locked));
        } },
      });
      void label;
      return input;
    });
    this.lockInput = h("input", {
      type: "checkbox", id: "f-size-lock", checked: this.locked, attrs: { name: "size-lock" },
      on: { change: (e) => {
        this.locked = (e.target as HTMLInputElement).checked;
        try { localStorage.setItem("studio-size-lock", this.locked ? "on" : "off"); } catch { /* blocked */ }
      } },
    });
    return h("section", { class: "panel-section" },
      h("h3", { class: "section-title", text: "Хэмжээ" }),
      h("div", { class: "field-grid field-grid-3" }, ...AXES.map(([label, axis]) =>
        h("div", { class: "field" },
          h("label", { class: "field-label", attrs: { for: `f-size-${axis}` }, text: `${label} (м)` }),
          this.sizeInputs[axis]))),
      h("label", { class: "check-row compact", attrs: { for: "f-size-lock" } }, this.lockInput,
        h("span", { text: "Харьцааг хадгалах (нэгийг өөрчлөхөд бүгд хамт өснө)" })),
      h("div", { class: "field-grid" }, this.numberField(SCALE_FIELD)),
      this.sizeText!,
    );
  }

  /** Lock: the object becomes part of the map (no dragging, turning, resizing; clicks go to the map). */
  private lockSection(): HTMLElement {
    this.lockInput2 = h("input", {
      type: "checkbox", id: "f-locked", attrs: { name: "locked" },
      on: { change: (e) => this.commit({ locked: (e.target as HTMLInputElement).checked }) },
    });
    this.lockNote = h("p", { class: "field-note" });
    return h("section", { class: "panel-section lock-section" },
      h("label", { class: "check-row", attrs: { for: "f-locked" } }, this.lockInput2,
        h("span", { text: "Түгжих — газрын зургийн нэг хэсэг болгох" })),
      this.lockNote);
  }

  /** Schedule: on/off and daily hours (Ulaanbaatar time) when the object is in the city. */
  private scheduleSection(): HTMLElement {
    const commitSchedule = () => {
      const every = Number(this.scheduleEvery?.value) || undefined;
      const show = !this.scheduleEveryField?.hidden;
      const next: Schedule = { on: !!this.scheduleOn?.checked, from: this.scheduleFrom?.value || undefined, to: this.scheduleTo?.value || undefined,
        ...(show && every ? { every } : {}) };
      this.commit({ schedule: next });
    };
    this.scheduleOn = h("input", { type: "checkbox", id: "f-sched-on", attrs: { name: "schedule-on" }, on: { change: commitSchedule } });
    const time = (id: string) => h("input", { class: "field-input", type: "time", id, attrs: { name: id, step: 300 }, on: { change: commitSchedule } });
    this.scheduleFrom = time("f-sched-from");
    this.scheduleTo = time("f-sched-to");
    this.scheduleNote = h("p", { class: "field-note", attrs: { role: "status" } });
    this.scheduleEvery = h("select", { class: "field-input", id: "f-sched-every", attrs: { name: "schedule-every" }, on: { change: commitSchedule } },
      h("option", { value: "", text: "Өдөрт нэг удаа" }),
      ...[1, 2, 3, 4, 6, 8, 12].map((n) => h("option", { value: String(n), text: `${n} цаг тутам` })));
    this.scheduleEveryField = h("div", { class: "field" },
      h("label", { class: "field-label", attrs: { for: "f-sched-every" }, text: "Давтах" }), this.scheduleEvery);
    this.scheduleFromLabel = h("label", { class: "field-label", attrs: { for: "f-sched-from" }, text: "Эхлэх цаг" });
    this.scheduleToLabel = h("label", { class: "field-label", attrs: { for: "f-sched-to" }, text: "Дуусах цаг" });
    this.scheduleHelp = h("p", { class: "field-note" });
    return h("section", { class: "panel-section", attrs: { "aria-labelledby": "sched-title" } },
      h("h3", { class: "section-title", id: "sched-title", text: "Хуваарь" }),
      h("label", { class: "check-row", attrs: { for: "f-sched-on" } }, this.scheduleOn, h("span", { text: "Асаалттай — хотод харагдана" })),
      h("div", { class: "field-grid" },
        h("div", { class: "field" }, this.scheduleFromLabel, this.scheduleFrom),
        h("div", { class: "field" }, this.scheduleToLabel, this.scheduleTo)),
      this.scheduleEveryField,
      this.scheduleNote,
      this.scheduleHelp);
  }

  /** "Put it where the old building stood": fits the object to a hidden NUDEL building's footprint. */
  private fitSection(): HTMLElement {
    this.fitSignature = "";
    this.fitBox = h("div", { class: "fit-box" });
    return h("section", { class: "panel-section", attrs: { "aria-labelledby": "fit-title" } },
      h("h3", { class: "section-title", id: "fit-title", text: "Барилгын оронд тавих" }),
      this.fitBox);
  }

  private renderFit(object: PlacedObject): void {
    const box = this.fitBox;
    if (!box) return;
    const usable = this.state.hiddenBuildings.filter((b) => b.footprint?.[0]?.length);
    const ready = !!this.baseSizeOf(object.id);
    const locked = !!object.locked;
    const signature = `${usable.map(hiddenKey).join("|")}:${ready}:${locked}`;
    if (signature === this.fitSignature || box.contains(document.activeElement)) return;
    this.fitSignature = signature;
    if (!usable.length) {
      box.replaceChildren(h("p", { class: "field-note", text: this.state.hiddenBuildings.length
        ? "Нуусан барилгуудын хэлбэр хадгалагдаагүй байна (хуучин хувилбараар нуусан). «Объектууд» табаас харуулаад «Барилга солих»-оор дахин нууна уу."
        : "Эхлээд дээд талын «Барилга солих» товчоор хуучин барилгаа нууна уу. Дараа нь энд нэг товчоор тааруулна." }));
      return;
    }
    // Nearest hidden building first: usually the one this object is meant to replace.
    const near = (b: HiddenBuilding) => Math.hypot((b.lng - object.lng) * Math.cos((object.lat * Math.PI) / 180), b.lat - object.lat);
    const sorted = [...usable].sort((a, b) => near(a) - near(b));
    const all = this.state.hiddenBuildings;
    const select = h("select", { class: "field-input", id: "f-fit-building", attrs: { name: "fit-building" } },
      ...sorted.map((b) => h("option", { attrs: { value: hiddenKey(b) }, text: `Барилга ${all.indexOf(b) + 1} · ${fmt.metres(b.height)} м өндөр` })));
    const fit = (mode: FitMode) => {
      const id = this.state.selectedId;
      const base = id ? this.baseSizeOf(id) : undefined;
      const building = usable.find((b) => hiddenKey(b) === select.value);
      if (!id || !base || !building?.footprint) return;
      const patch = fitToBuilding(base, { footprint: building.footprint, height: building.height }, mode);
      if (patch) this.state.update(id, patch);
    };
    box.replaceChildren(
      h("div", { class: "field" },
        h("label", { class: "field-label", attrs: { for: "f-fit-building" }, text: "Хуучин барилга" }),
        select),
      h("div", { class: "fit-actions" },
        h("button", { class: "btn btn-primary", type: "button", disabled: !ready || locked,
          on: { click: () => fit("exact") } }, h("span", { text: "Яг тааруулах" })),
        h("button", { class: "btn btn-ghost", type: "button", disabled: !ready || locked,
          on: { click: () => fit("proportional") } }, h("span", { text: "Харьцаагаар багтаах" })),
      ),
      h("p", { class: "field-note", text: "Яг тааруулах: суурь, чиглэл, өргөн, урт, өндрийг хуучин барилгатай ижил болгоно (загварыг сунгана). Харьцаагаар багтаах: загварын хэлбэрийг хадгалж суурин дээр багтаана." }),
    );
  }

  /** Controls the module's own code offers: atmosphere, paint, speed, timeline phase, action. */
  private moduleSection(object: PlacedObject): HTMLElement | null {
    this.moduleInputs = {};
    const def = moduleById(object.assetId);
    if (!def) return null;
    const settings = () => this.state.selected?.module ?? defaultModuleSettings(def);
    const setModule = (patch: Partial<NonNullable<PlacedObject["module"]>>) => this.commit({ module: { ...settings(), ...patch } });

    const atmosphere = h("select", {
      class: "field-input", id: "m-atmosphere", attrs: { name: "atmosphere" },
      on: { change: (e) => setModule({ atmosphere: (e.target as HTMLSelectElement).value as AtmosphereChoice }) },
    }, ...(Object.keys(ATMOSPHERE_LABEL) as AtmosphereChoice[]).map((k) => h("option", { value: k, text: ATMOSPHERE_LABEL[k] })));
    this.moduleInputs.atmosphere = atmosphere;
    const rows: HTMLElement[] = [
      h("div", { class: "field" }, h("label", { class: "field-label", attrs: { for: "m-atmosphere" }, text: "Орчин" }), atmosphere),
    ];

    if (def.presets) {
      const preset = h("select", {
        class: "field-input", id: "m-preset", attrs: { name: "preset" },
        on: { change: (e) => setModule({ preset: Number((e.target as HTMLSelectElement).value) }) },
      }, ...def.presets.map((label, i) => h("option", { value: String(i), text: label, attrs: { translate: "no" } })));
      this.moduleInputs.preset = preset;
      rows.push(h("div", { class: "field" }, h("label", { class: "field-label", attrs: { for: "m-preset" }, text: "Өнгө" }), preset));
    }

    if (def.speed) {
      const spec = def.speed;
      const out = h("output", { class: "range-value", attrs: { for: "m-speed" } });
      const speed = h("input", {
        type: "range", id: "m-speed", min: String(spec.min), max: String(spec.max), step: String(spec.step),
        attrs: { name: "speed" },
        on: {
          input: (e) => { out.value = `${(e.target as HTMLInputElement).value}×`; this.runtimeOf(object.id)?.setSpeed?.(Number((e.target as HTMLInputElement).value)); },
          change: (e) => setModule({ speed: Number((e.target as HTMLInputElement).value) }),
        },
      });
      this.moduleInputs.speed = speed;
      this.moduleInputs.speedOut = out;
      rows.push(h("div", { class: "field" },
        h("div", { class: "range-head" }, h("label", { class: "field-label", attrs: { for: "m-speed" }, text: spec.label }), out),
        speed));
    }

    if (def.phaseSeconds) {
      const phaseMax = Math.round(this.runtimeOf(object.id)?.cycleSeconds ?? def.phaseSeconds);
      const out = h("output", { class: "range-value", attrs: { for: "m-phase" }, text: "—" });
      rows.push(h("div", { class: "field" },
        h("div", { class: "range-head" }, h("label", { class: "field-label", attrs: { for: "m-phase" }, text: "Үе шат руу шилжих (сек)" }), out),
        h("input", {
          type: "range", id: "m-phase", min: "0", max: String(phaseMax), step: "0.5", value: "0",
          attrs: { name: "phase" },
          on: { input: (e) => {
            const v = Number((e.target as HTMLInputElement).value);
            out.value = `${v} / ${phaseMax}`;
            this.runtimeOf(object.id)?.setPhaseTime?.(v);
          } },
        })));
    }

    const actionButton = def.actionLabel && h("button", {
      class: "btn btn-ghost", type: "button",
      on: { click: () => {
        const runtime = this.runtimeOf(object.id);
        if (runtime?.triggerAction) runtime.triggerAction();
      } },
    }, h("span", { text: def.actionLabel }));

    return h("section", { class: "panel-section", attrs: { "aria-labelledby": "module-title" } },
      h("h3", { class: "section-title", id: "module-title", text: "Модулийн тохиргоо" }),
      h("div", { class: "module-fields" }, ...rows),
      actionButton || null,
      h("p", { class: "field-note", text: def.description }),
    );
  }

  private numberField(f: FieldSpec): HTMLElement {
    const id = `f-${f.key}`;
    const input = h("input", {
      class: "field-input num", id, type: "number", step: String(f.step),
      attrs: { name: f.key, inputmode: "decimal", autocomplete: "off", min: f.min, max: f.max },
      on: {
        change: (e) => {
          const raw = (e.target as HTMLInputElement).value;
          if (raw.trim() === "") { this.fill(this.state.selected!); return; }
          this.commit({ [f.key]: Number(raw) } as ObjectPatch);
        },
      },
    });
    this.inputs.set(f.key, input);
    return h("div", { class: "field" },
      h("label", { class: "field-label", attrs: { for: id }, text: f.unit ? `${f.label} (${f.unit})` : f.label }),
      input,
    );
  }

  private fill(object: PlacedObject): void {
    for (const group of [...GROUPS, { title: "", fields: [SCALE_FIELD] }]) {
      for (const f of group.fields) {
        const input = this.inputs.get(f.key);
        // Never overwrite a field the admin is typing in.
        if (input && document.activeElement !== input) input.value = round(object[f.key], f.digits);
      }
    }
    const name = this.inputs.get("name");
    if (name && document.activeElement !== name) name.value = object.name;
    if (this.routeSection) this.renderRoute(object);
    const def = moduleById(object.assetId);
    if (def) {
      const m = object.module ?? defaultModuleSettings(def);
      if (this.moduleInputs.atmosphere) this.moduleInputs.atmosphere.value = m.atmosphere;
      if (this.moduleInputs.preset) this.moduleInputs.preset.value = String(m.preset ?? 0);
      if (this.moduleInputs.speed && document.activeElement !== this.moduleInputs.speed) {
        this.moduleInputs.speed.value = String(m.speed ?? def.speed?.default ?? 1);
        if (this.moduleInputs.speedOut) this.moduleInputs.speedOut.value = `${this.moduleInputs.speed.value}×`;
      }
    }
    const visible = this.inputs.get("visible");
    if (visible) visible.checked = object.visible;
    this.renderFit(object);
    const sched = object.schedule;
    const typing = (el?: HTMLElement) => !!el && document.activeElement === el;
    if (this.scheduleOn) this.scheduleOn.checked = sched ? sched.on : true;
    if (this.scheduleFrom && !typing(this.scheduleFrom)) this.scheduleFrom.value = sched?.from ?? "";
    if (this.scheduleTo && !typing(this.scheduleTo)) this.scheduleTo.value = sched?.to ?? "";
    if (this.scheduleFrom) this.scheduleFrom.disabled = sched ? !sched.on : false;
    if (this.scheduleTo) this.scheduleTo.disabled = sched ? !sched.on : false;
    const show = !!moduleById(object.assetId)?.show;
    if (this.scheduleEveryField) this.scheduleEveryField.hidden = !show;
    if (this.scheduleEvery && !typing(this.scheduleEvery)) { this.scheduleEvery.value = sched?.every ? String(sched.every) : ""; this.scheduleEvery.disabled = sched ? !sched.on : false; }
    if (this.scheduleFromLabel) this.scheduleFromLabel.textContent = show ? "Гарч ирэх цаг" : "Эхлэх цаг";
    if (this.scheduleToLabel) this.scheduleToLabel.textContent = show ? "Сүүлийн удаа (заавал биш)" : "Дуусах цаг";
    if (this.scheduleHelp) this.scheduleHelp.textContent = show
      ? "Хөлөг гарч ирэх цагтаа хотын захаас нисэж ирээд маршрутаараа нэг тойрч, төгсгөлийн цэг дээр гэрлээ тусгаад гэрлийн хурдаар үсэрч алга болно. Дараа нь «Давтах» цаг өнгөрөхөд дахин гарч ирнэ. Улаанбаатарын цагаар. Сонгосон үед засварлахад зориулж тасралтгүй харагдана."
      : "Цаг хоёуланг нь хоосон үлдээвэл бүтэн өдөр. Дуусах цаг эхлэхээс өмнө бол шөнө дундыг давна (22:00–02:00). Улаанбаатарын цагаар.";
    if (this.scheduleNote) this.scheduleNote.textContent = show ? describeShow(sched, this.runtimeOf(object.id)?.cycleSeconds) : describeSchedule(sched);
    const locked = !!object.locked;
    if (this.lockInput2) this.lockInput2.checked = locked;
    if (this.lockNote) this.lockNote.textContent = locked
      ? "Түгжээтэй: хөдлөхгүй, эргэхгүй, газрын зураг дээр дарахад сонгогдохгүй. Засах бол түгжээг авна уу."
      : "Түгжвэл барилга газрын зургийн нэг хэсэг болж, санамсаргүй хөдлөхгүй.";
    for (const [key, input] of this.inputs) if (key !== "name" && key !== "visible") input.disabled = locked;
    this.root.classList.toggle("is-locked", locked);
    const remove = this.root.querySelector<HTMLButtonElement>('[data-action="remove"]');
    if (remove) remove.disabled = locked;
    const base = this.baseSizeOf(object.id);
    const size = base ? placedSize(base, object) : undefined;
    this.sizeInputs.forEach((input, axis) => {
      input.disabled = !size || locked;
      if (document.activeElement !== input) input.value = size ? String(Math.round(size[axis] * 100) / 100) : "";
    });
    if (this.sizeText) {
      const st = object.stretch ?? [1, 1, 1];
      const stretched = st.some((v) => v !== 1);
      this.sizeText.textContent = !size
        ? "Хэмжээ тооцоолж байна…"
        : `Бодит хэмжээ: ${fmt.metres(size[0])} × ${fmt.metres(size[1])} × ${fmt.metres(size[2])} м${stretched ? " · тэнхлэгээр сунгасан" : ""}`;
    }
  }
}
