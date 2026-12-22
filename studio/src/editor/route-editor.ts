import { Marker, type GeoJSONSource, type Map as MlMap } from "maplibre-gl";
import type { EditorState } from "../world/objects/editor-state";
import { insertionIndex, lngLatToLocal, localToLngLat, type PlacedObject } from "../world/objects/model";
import { defaultModuleSettings, moduleById, type RoutePoint, type RouteSpec } from "../world/modules/registry";
import type { Toasts } from "./feedback";
import { buildGraph, liftAboveBuildings, loadBuildings, loadRoads, routeAlongStreets, type LngLat } from "../world/streets";

const SOURCE = "studio-route";

/** Sükhbaatar's statue in the middle of Sükhbaatar Square. */
const STATUE: LngLat = [106.91762, 47.91868];
/**
 * A tour for a flying ship: in from the west edge of the city, once round the centre, slowing and
 * descending to hover over the statue. [lng, lat, metres above ground].
 */
const CITY_TOUR: [number, number, number][] = [
  [106.880, 47.912, 220], [106.900, 47.928, 160], [106.918, 47.932, 150], [106.936, 47.926, 150],
  [106.940, 47.912, 150], [106.926, 47.903, 140], [106.906, 47.904, 120], [106.900, 47.915, 90],
  [106.908, 47.921, 65], [STATUE[0], STATUE[1], 45],
];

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

  /** Walking modules follow the streets unless the admin turned it off. */
  streetMode(o: PlacedObject): boolean {
    return this.spec(o)?.kind === "loop" && o.module?.streets !== false;
  }

  /** The points the admin edits: their own few points on streets, otherwise the route itself. */
  controls(o: PlacedObject): RoutePoint[] | undefined {
    const points = this.points(o);
    if (!this.streetMode(o)) return points;
    if (o.module?.waypoints?.length) return o.module.waypoints;
    // Streets, not yet edited: start from one point at the robot; each point added on the map
    // becomes a stop the robot walks to (and back from) along the streets.
    if (!points?.length) return points;
    const n = points.length;
    return [[round(points.reduce((s, p) => s + p[0], 0) / n), 0, round(points.reduce((s, p) => s + p[2], 0) / n)]];
  }

  /** Sets the admin's points: on streets the route between them is worked out first. */
  setControls(o: PlacedObject, points: RoutePoint[]): void {
    if (this.streetMode(o)) void this.routeStreets(o, points);
    else if (this.liftMode(o)) void this.liftFlight(o, points);
    else this.setPoints(o, points);
  }

  /**
   * The ready-made city tour: the ship moves to the statue (its hover point) and its route becomes
   * the tour, lifted over any building in the way.
   */
  cityTour(o: PlacedObject): void {
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    const at = { ...o, lng: STATUE[0], lat: STATUE[1] };
    const up = o.scale * (o.stretch?.[1] ?? 1);
    const route = CITY_TOUR.map(([lng, lat, h]) => {
      const [x, z] = lngLatToLocal(at, lng, lat);
      return [round(x), round(h / up), round(z)] as RoutePoint;
    });
    this.state.update(o.id, { lng: at.lng, lat: at.lat, altitude: 0, module: { ...settings, route } });
    this.map?.flyTo({ center: [106.912, 47.917], zoom: 13.4, pitch: 50, duration: 1200 });
    const now = this.state.find(o.id);
    if (now && this.liftMode(now)) void this.liftFlight(now, route);
    this.toasts.show("Хотыг тойрох нислэг тохирлоо: баруун захаас нисэж ирээд хотыг тойрч, Сүхбаатарын хөшөөн дээр гэрлээ тусгана.");
  }

  /** Flying modules keep above the buildings under their route unless the admin turned it off. */
  liftMode(o: PlacedObject): boolean {
    return this.spec(o)?.kind === "flight" && o.module?.aboveBuildings !== false;
  }

  /** Turns "fly above buildings" on (and lifts the route now) or off. */
  setAboveBuildings(o: PlacedObject, on: boolean): void {
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    this.state.update(o.id, { module: { ...settings, aboveBuildings: on } });
    const now = this.state.find(o.id);
    const points = now && this.points(now);
    if (on && now && points) void this.liftFlight(now, points);
  }

  /** Raises the flight points over the tallest building under each leg, then stores the route. */
  private async liftFlight(o: PlacedObject, points: RoutePoint[]): Promise<void> {
    const template = (this.map?.getSource("openmaptiles") as unknown as { tiles?: string[] } | undefined)?.tiles?.[0];
    this.setPoints(o, points); // show the change at once; heights follow when the buildings are read
    if (!template) return;
    const run = ++this.routing;
    this.busy = true;
    this.listeners.forEach((l) => l());
    try {
      const flight = points.map(([x, y, z]) => { const p = localToLngLat(o, x, z); return { at: [p.lng, p.lat] as LngLat, height: y }; });
      const heights = liftAboveBuildings(flight, await loadBuildings(template, flight.map((f) => f.at)));
      if (run !== this.routing) return;
      const raised = heights.filter((h, i) => h > points[i][1]).length;
      if (!raised) return;
      const current = this.state.find(o.id);
      if (!current) return;
      this.state.update(o.id, { module: { ...(current.module ?? defaultModuleSettings(moduleById(o.assetId)!)),
        route: points.map(([x, , z], i) => [round(x), heights[i], round(z)] as RoutePoint) } });
      this.toasts.show(`Барилгын дээгүүр нисэхээр ${raised} цэгийн өндрийг өсгөлөө.`);
    } catch {
      /* heights stay as set */
    } finally {
      if (run === this.routing) { this.busy = false; this.listeners.forEach((l) => l()); }
    }
  }

  /** Turns street following on or off. Off: the route runs straight between the admin's points. */
  setStreets(o: PlacedObject, on: boolean): void {
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    if (on) {
      const points = this.controls(o);
      this.state.update(o.id, { module: { ...settings, streets: true } });
      const now = this.state.find(o.id);
      if (now && points) void this.routeStreets(now, points);
    } else {
      const { waypoints, ...rest } = settings;
      this.state.update(o.id, { module: { ...rest, streets: false, ...(waypoints ? { route: waypoints } : {}) } });
    }
  }

  private routing = 0;
  /** Works out the street path through the points and stores both in one undo step. */
  private async routeStreets(o: PlacedObject, points: RoutePoint[]): Promise<void> {
    const map = this.map;
    const template = (map?.getSource("openmaptiles") as unknown as { tiles?: string[] } | undefined)?.tiles?.[0];
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    const waypoints = points.map(([x, y, z]) => [round(x), round(y), round(z)] as RoutePoint);
    const straight = () => this.state.update(o.id, { module: { ...settings, waypoints, route: waypoints } });
    if (!template) { straight(); return; }
    const run = ++this.routing;
    this.busy = true;
    this.listeners.forEach((l) => l());
    try {
      const ll = waypoints.map(([x, , z]) => { const p = localToLngLat(o, x, z); return [p.lng, p.lat] as LngLat; });
      const graph = buildGraph(await loadRoads(template, ll));
      if (run !== this.routing) return; // a newer edit took over
      const path = routeAlongStreets(graph, ll, true);
      const current = this.state.find(o.id) ?? o;
      const base = current.module ?? settings;
      if (!path || path.length < 3) {
        this.toasts.show("Зарим цэгийн хооронд гудамж олдсонгүй: тэр хэсэгт шулуун явна. Цэгээ зам руу ойртуулна уу.", { tone: "error" });
        this.state.update(o.id, { module: { ...base, waypoints, route: waypoints } });
        return;
      }
      const route = path.map(([lng, lat]) => { const [x, z] = lngLatToLocal(current, lng, lat); return [round(x), 0, round(z)] as RoutePoint; });
      this.state.update(o.id, { module: { ...base, streets: true, waypoints, route } });
    } catch {
      straight();
    } finally {
      if (run === this.routing) { this.busy = false; this.listeners.forEach((l) => l()); }
    }
  }
  /** True while a street route is being worked out. */
  busy = false;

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
    if (!o.module?.route && !o.module?.waypoints) return;
    const { route: _old, waypoints: _w, ...rest } = o.module;
    void _old; void _w;
    this.state.update(o.id, { module: rest });
  }

  setPoints(o: PlacedObject, points: RoutePoint[]): void {
    const settings = o.module ?? defaultModuleSettings(moduleById(o.assetId)!);
    this.state.update(o.id, { module: { ...settings, route: points.map(([x, y, z]) => [round(x), round(y), round(z)]) } });
  }

  setHeight(o: PlacedObject, index: number, height: number): void {
    const pts = this.controls(o);
    if (!pts || !Number.isFinite(height)) return;
    this.setControls(o, pts.map((p, i) => (i === index ? [p[0], Math.max(0, height), p[2]] : p)));
  }

  removePoint(o: PlacedObject, index: number): void {
    const spec = this.spec(o);
    const pts = this.controls(o);
    if (!spec || !pts) return;
    const min = this.streetMode(o) ? 2 : spec.min;
    if (pts.length <= min) { this.toasts.show(spec.tooFew, { tone: "error" }); return; }
    this.setControls(o, pts.filter((_, i) => i !== index));
  }

  private addPoint(o: PlacedObject, lng: number, lat: number): void {
    const spec = this.spec(o);
    const pts = this.controls(o);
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
    this.setControls(o, next);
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
    this.drawMarkers(o, spec, o && spec ? this.controls(o) : undefined);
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
          const now = current && this.controls(current);
          if (!current || !now || index < 0) return;
          const ll = marker!.getLngLat();
          const [nx, nz] = lngLatToLocal(current, ll.lng, ll.lat);
          this.setControls(current, now.map((p, k) => (k === index ? [nx, p[1], nz] : p)));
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
