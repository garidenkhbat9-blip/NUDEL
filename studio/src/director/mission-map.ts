import { Marker, type GeoJSONSource, type Map as MlMap } from "maplibre-gl";
import type { Mission, MissionPoint } from "./content";
import { LIMITS } from "./content";

const SOURCE = "studio-missions";
const EMPTY = { type: "FeatureCollection" as const, features: [] };

/** A circle of `metres` around a point, as a polygon on the ground. */
function circle({ lng, lat }: MissionPoint, metres: number) {
  const dLat = metres / 111_195, dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}

/** Draws the chosen mission's points; a click on the map adds one, dragging moves it, Delete removes it. */
export class MissionMap {
  private map?: MlMap;
  private markers: Marker[] = [];
  private mission: Mission | undefined;
  private readonly change: (points: MissionPoint[]) => void;
  constructor(change: (points: MissionPoint[]) => void) { this.change = change; }

  attach(map: MlMap): void {
    this.map = map;
    this.markers = [];
    map.on("style.load", () => this.draw());
    map.on("click", (e) => {
      const m = this.mission;
      if (!m || m.kind !== "visit" || m.points.length >= LIMITS.points) return;
      this.change([...m.points, { lng: round(e.lngLat.lng), lat: round(e.lngLat.lat) }]);
    });
    this.draw();
  }

  /** The mission being edited, or undefined to take its points off the map. */
  show(mission: Mission | undefined): void {
    this.mission = mission;
    this.draw();
  }

  focus(): void {
    const points = this.mission?.kind === "visit" ? this.mission.points : [];
    if (!points.length || !this.map) return;
    const lngs = points.map((p) => p.lng), lats = points.map((p) => p.lat);
    this.map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: 120, maxZoom: 16.5, pitch: 45, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900 });
  }

  private draw(): void {
    const map = this.map;
    if (!map) return;
    const m = this.mission?.kind === "visit" ? this.mission : undefined;
    const points = m?.points ?? [];
    try {
      if (!map.getSource(SOURCE)) {
        if (!m) return;
        map.addSource(SOURCE, { type: "geojson", data: EMPTY });
        map.addLayer({ id: `${SOURCE}-area`, type: "fill", source: SOURCE, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#4fd8eb", "fill-opacity": 0.28 } });
        map.addLayer({ id: `${SOURCE}-line`, type: "line", source: SOURCE, paint: { "line-color": "#4fd8eb", "line-width": 2.5 } });
      }
      map.getSource<GeoJSONSource>(SOURCE)?.setData({
        type: "FeatureCollection",
        features: [
          ...points.map((p) => circle(p, m!.radius)),
          ...(m?.ordered && points.length > 1 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: points.map((p) => [p.lng, p.lat]) } }] : []),
        ],
      });
    } catch { /* the style is still loading: style.load draws again */ }

    while (this.markers.length > points.length) this.markers.pop()!.remove();
    points.forEach((p, i) => {
      let marker = this.markers[i];
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "route-pin";
        el.textContent = String(i + 1);
        el.setAttribute("aria-label", `${i + 1}-р цэг. Чирж зөөнө, Delete дарж устгана.`);
        marker = this.markers[i] = new Marker({ element: el, draggable: true }).setLngLat(p).addTo(map);
        const now = () => this.mission?.points ?? [];
        const at = marker;
        marker.on("dragend", () => {
          const ll = at.getLngLat();
          this.change(now().map((q, k) => (k === i ? { lng: round(ll.lng), lat: round(ll.lat) } : q)));
        });
        el.addEventListener("click", (e) => e.stopPropagation());
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          e.preventDefault(); e.stopPropagation();
          this.change(now().filter((_, k) => k !== i));
        });
      } else marker.setLngLat(p);
    });
  }
}
const round = (n: number) => Math.round(n * 1e6) / 1e6;
