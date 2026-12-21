import { Marker, type GeoJSONSource, type Map as MlMap } from "maplibre-gl";
import type { EditorState } from "../world/objects/editor-state";
import { insertionIndex, lngLatToLocal, localToLngLat, type PlacedObject } from "../world/objects/model";
import { defaultModuleSettings, moduleById, type RoutePoint, type RouteSpec } from "../world/modules/registry";
import type { Toasts } from "./feedback";

const SOURCE = "studio-route";

/**
 * Draws a module's route on the map and lets the admin drag, add and remove its points.
 * Points are stored in object-local metres, so moving or turning the object carries its route along.
 */
export class RouteEditor {
  private map?: MlMap;
  private editingId: string | null = null;
  private markers: Marker[] = [];
  private defaults = new Map<string, RoutePoint[]>();
  private listeners: (() => void)[] = [];
  private readonly state: EditorState;
  private readonly toasts: Toasts;

  constructor(state: EditorState, toasts: Toasts) {
    this.state = state;
    this.toasts = toasts;
    state.onChange(() => {
      if (this.editingId && !state.find(this.editingId)) this.stop();
      if (this.editingId && state.selectedId !== this.editingId) this.stop();
      this.draw();
    });
  }

  attach(map: MlMap): void {
    this.map = map;
    map.on("style.load", () => this.draw());
    map.on("click", (e) => {
      if (!this.editingId) return;
      const o = this.state.find(this.editingId);
      if (o) this.addPoint(o, e.lngLat.lng, e.lngLat.lat);
    });
    this.draw();
  }

  onChange(listener: () => void): void { this.listeners.push(listener); }
  get editing(): string | null { return this.editingId; }
  spec(o: PlacedObject): RouteSpec | undefined { return moduleById(o.assetId)?.route; }

  /** The object's route (custom, or the module's original), or undefined while the original loads. */
  points(o: PlacedObject): RoutePoint[] | undefined {
    if (o.module?.route) return o.module.route;
    const spec = this.spec(o);
    if (!spec) return undefined;
    const cached = this.defaults.get(o.assetId);
    if (!cached) {
      void spec.defaults().then((pts) => {
        this.defaults.set(o.assetId, pts);
        this.draw();
        this.listeners.forEach((l) => l());
      });
    }
    return cached;
  }

  start(id: string): void {
    this.editingId = id;
    this.draw();
    this.listeners.forEach((l) => l());
  }

  stop(): void {
    if (!this.editingId) return;
    this.editingId = null;
    this.draw();
    this.listeners.forEach((l) => l());
  }

  toggle(id: string): void { if (this.editingId === id) this.stop(); else this.start(id); }

  reset(o: PlacedObject): void {
    if (!o.module?.route) return;
    const { route: _old, ...rest } = o.module;
    void _old;
    this.state.update(o.id, { module: rest });
  }

  setPoints(o: PlacedObject, points: RoutePoint[]): void {
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    this.state.update(o.id, { module: { ...settings, route: points.map(([x, y, z]) => [round(x), round(y), round(z)]) } });
  }

  setHeight(o: PlacedObject, index: number, height: number): void {
    const pts = this.points(o);
    if (!pts || !Number.isFinite(height)) return;
    this.setPoints(o, pts.map((p, i) => (i === index ? [p[0], Math.max(0, height), p[2]] : p)));
  }

  removePoint(o: PlacedObject, index: number): void {
    const spec = this.spec(o);
    const pts = this.points(o);
    if (!spec || !pts) return;
    if (pts.length <= spec.min) { this.toasts.show(spec.tooFew, { tone: "error" }); return; }
    this.setPoints(o, pts.filter((_, i) => i !== index));
  }

  private addPoint(o: PlacedObject, lng: number, lat: number): void {
    const spec = this.spec(o);
    const pts = this.points(o);
    if (!spec || !pts) return;
    const [x, z] = lngLatToLocal(o, lng, lat);
    const closed = spec.kind !== "flight";
    const at = insertionIndex(pts, x, z, closed, spec.kind === "flight");
    // New points take the height of their neighbours (flight altitude, cable height); ground paths stay at 0.
    const before = pts[Math.max(0, at - 1)];
    const after = pts[at % pts.length] ?? before;
    const y = spec.heights ? round((before[1] + after[1]) / 2) : 0;
    const next = [...pts];
    next.splice(at, 0, [x, y, z]);
    this.setPoints(o, next);
  }

  /** Redraws the route line for the selected route module and the draggable points while editing. */
  private draw(): void {
    const map = this.map;
    if (!map) return;
    const o = this.state.selected;
    const spec = o && this.spec(o);
    const pts = o && spec ? this.points(o) : undefined;
    const coords = o && pts ? pts.map(([x, , z]) => { const p = localToLngLat(o, x, z); return [p.lng, p.lat]; }) : [];
    if (spec && spec.kind !== "flight" && coords.length > 2) coords.push(coords[0]);
    const data = { type: "FeatureCollection" as const, features: coords.length > 1
      ? [{ type: "Feature" as const, properties: { editing: this.editingId === o?.id }, geometry: { type: "LineString" as const, coordinates: coords } }]
      : [] };
    // isStyleLoaded() stays false while tiles stream in; the line can be added as soon as the style JSON is in.
    const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
    if (source) source.setData(data);
    else try {
      map.addSource(SOURCE, { type: "geojson", data });
      map.addLayer({
        id: SOURCE, type: "line", source: SOURCE,
        paint: {
          "line-color": "#4FD8EB",
          "line-width": ["case", ["get", "editing"], 3, 2],
          "line-opacity": ["case", ["get", "editing"], 0.95, 0.55],
          "line-dasharray": [2, 1.5],
        },
      });
    } catch {
      map.once("styledata", () => this.draw());
    }
    this.drawMarkers(o, spec, pts);
  }

  private drawMarkers(o: PlacedObject | undefined, spec: RouteSpec | undefined, pts: RoutePoint[] | undefined): void {
    const editing = !!o && !!spec && !!pts && this.editingId === o.id;
    const count = editing ? pts!.length : 0;
    while (this.markers.length > count) this.markers.pop()!.remove();
    if (!editing || !this.map) return;
    pts!.forEach(([x, , z], i) => {
      const at = localToLngLat(o!, x, z);
      let marker = this.markers[i];
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "route-pin";
        marker = new Marker({ element: el, draggable: true }).setLngLat([at.lng, at.lat]).addTo(this.map!);
        marker.on("dragend", () => {
          const index = this.markers.indexOf(marker!);
          const current = this.state.selected;
          const now = current && this.points(current);
          if (!current || !now || index < 0) return;
          const ll = marker!.getLngLat();
          const [nx, nz] = lngLatToLocal(current, ll.lng, ll.lat);
          this.setPoints(current, now.map((p, k) => (k === index ? [nx, p[1], nz] : p)));
        });
        el.addEventListener("click", (e) => e.stopPropagation());
        el.addEventListener("keydown", (e) => {
          const index = this.markers.indexOf(marker!);
          const current = this.state.selected;
          if (!current || index < 0) return;
          if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); this.removePoint(current, index); }
        });
        this.markers[i] = marker;
      } else {
        marker.setLngLat([at.lng, at.lat]);
      }
      const el = marker.getElement();
      const label = spec!.pointLabel(i, pts!.length);
      el.textContent = spec!.kind === "flight" && i === pts!.length - 1 ? "◎" : String(i + 1);
      el.setAttribute("aria-label", `${label}. Чирж зөөнө, Delete дарж устгана.`);
      el.title = label;
      el.dataset.end = String(spec!.kind === "flight" && i === pts!.length - 1);
    });
  }
}

const round = (v: number) => Math.round(v * 100) / 100;
