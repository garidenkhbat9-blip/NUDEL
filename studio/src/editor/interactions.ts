import type { Map as MlMap } from "maplibre-gl";
import type { EditorState } from "../world/objects/editor-state";
import { offsetMetres, type AssetMeta } from "../world/objects/model";
import type { HiddenBuilding } from "../world/objects/editor-state";
import type { ObjectsLayer } from "../world/objects/objects-layer";
import { isTyping } from "./dom";
import { ASSET_DRAG_TYPE } from "./library";

interface Deps {
  viewport: HTMLElement;
  state: EditorState;
  layer: ObjectsLayer;
  assetOf: (id: string) => AssetMeta | undefined;
  place: (asset: AssetMeta, at: { lng: number; lat: number }) => void;
  remove: (id: string) => void;
  dialogOpen: () => boolean;
  /** False on the other pages and in Preview: the map is then only looked at. */
  editing: () => boolean;
  /** True while a route is being edited: map clicks add route points instead of clearing the selection. */
  routeEditing: () => boolean;
  /** "Replace building" tool: while active, clicks hide NUDEL buildings instead of picking objects. */
  buildingTool: {
    active(): boolean;
    exit(): void;
    at(x: number, y: number): HiddenBuilding | null;
    highlight(building: HiddenBuilding | null): void;
    hide(building: HiddenBuilding): void;
  };
}

const metresPerPixel = (map: MlMap, lat: number) =>
  (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());

/** Map-side editing: pick, drag, drop from the Library, keyboard nudges. */
export function installInteractions(map: MlMap, deps: Deps): () => void {
  const { state, layer, viewport } = deps;
  const container = map.getCanvasContainer();
  const canvas = map.getCanvas();
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  let drag: null | {
    id: string; pointerId: number; startX: number; startY: number;
    ground: { lng: number; lat: number }; start: { lng: number; lat: number; altitude: number }; moved: boolean;
    /** Set when the resize handle was grabbed: scale follows the pointer's distance from the centre. */
    resize?: { cx: number; cy: number; startDist: number; scale: number };
    /** Set when the rotate handle was grabbed: heading follows the pointer around the object. */
    rotate?: { lng: number; lat: number; startAngle: number; heading: number };
  } = null;
  /** Clockwise angle (degrees from east) from an object's base to the ground under a point. */
  const groundAngle = (lng: number, lat: number, x: number, y: number) => {
    const g = map.unproject([x, y]);
    const east = (g.lng - lng) * Math.cos((lat * Math.PI) / 180);
    const north = g.lat - lat;
    return (Math.atan2(-north, east) * 180) / Math.PI;
  };
  const nearRotate = (x: number, y: number) => {
    const rp = state.selectedId ? layer.rotateHandleScreen() : null;
    return !!rp && Math.hypot(rp.x - x, rp.y - y) <= 16;
  };
  const nearHandle = (x: number, y: number) => {
    const hp = state.selectedId ? layer.handleScreen() : null;
    return !!hp && Math.hypot(hp.x - x, hp.y - y) <= 16;
  };
  let pressedOnObject = false;
  let buildingDown: { x: number; y: number } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary || !deps.editing()) return;
    const p = local(e);
    if (deps.buildingTool.active()) { pressedOnObject = true; buildingDown = p; return; }
    const onRotate = nearRotate(p.x, p.y);
    const onHandle = !onRotate && nearHandle(p.x, p.y);
    const id = onHandle || onRotate ? state.selectedId : layer.pick(p.x, p.y);
    pressedOnObject = !!id;
    if (!id) return;
    // Take the gesture from MapLibre: this listener runs in the capture phase, before its handlers.
    e.stopPropagation();
    e.preventDefault();
    state.select(id);
    const o = state.find(id)!;
    const ground = map.unproject([p.x, p.y]);
    drag = { id, pointerId: e.pointerId, startX: p.x, startY: p.y, ground: { lng: ground.lng, lat: ground.lat }, start: { lng: o.lng, lat: o.lat, altitude: o.altitude }, moved: false };
    const centre = onHandle ? layer.screenPosition(id) : null;
    if (centre) drag.resize = { cx: centre.x, cy: centre.y, startDist: Math.max(8, Math.hypot(p.x - centre.x, p.y - centre.y)), scale: o.scale };
    if (onRotate) drag.rotate = { lng: o.lng, lat: o.lat, startAngle: groundAngle(o.lng, o.lat, p.x, p.y), heading: o.heading };
    container.setPointerCapture(e.pointerId);
    container.classList.add("is-dragging");
    map.dragPan.disable(); // touch input bypasses preventDefault on pointerdown
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!deps.editing()) return;
    const p = local(e);
    if (drag && e.pointerId === drag.pointerId) {
      e.stopPropagation();
      if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) < 3) return;
      drag.moved = true;
      if (drag.rotate) {
        const r = drag.rotate;
        let heading = r.heading + groundAngle(r.lng, r.lat, p.x, p.y) - r.startAngle;
        if (e.shiftKey) heading = Math.round(heading / 15) * 15; // Shift: 15° steps
        state.preview(drag.id, { heading });
      } else if (drag.resize) {
        const r = drag.resize;
        state.preview(drag.id, { scale: r.scale * (Math.hypot(p.x - r.cx, p.y - r.cy) / r.startDist) });
      } else if (e.shiftKey) {
        const altitude = drag.start.altitude + (drag.startY - p.y) * metresPerPixel(map, drag.start.lat);
        state.preview(drag.id, { altitude, lng: drag.start.lng, lat: drag.start.lat });
      } else {
        const now = map.unproject([p.x, p.y]);
        state.preview(drag.id, {
          lng: drag.start.lng + (now.lng - drag.ground.lng),
          lat: drag.start.lat + (now.lat - drag.ground.lat),
          altitude: drag.start.altitude,
        });
      }
      return;
    }
    if (deps.buildingTool.active()) {
      if (e.buttons === 0) deps.buildingTool.highlight(deps.buildingTool.at(p.x, p.y));
      return;
    }
    if (e.buttons === 0) {
      const rotate = nearRotate(p.x, p.y);
      const handle = !rotate && nearHandle(p.x, p.y);
      container.classList.toggle("is-over-rotate", rotate);
      container.classList.toggle("is-over-handle", handle);
      container.classList.toggle("is-over-object", !rotate && !handle && !!layer.pick(p.x, p.y));
    }
  };

  const endDrag = (e: PointerEvent) => {
    if (buildingDown && deps.buildingTool.active()) {
      const p = local(e);
      // A click (not a pan) on a building hides it.
      if (Math.hypot(p.x - buildingDown.x, p.y - buildingDown.y) < 4) {
        const building = deps.buildingTool.at(p.x, p.y);
        if (building) { deps.buildingTool.hide(building); deps.buildingTool.highlight(null); }
      }
      buildingDown = null;
      return;
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.stopPropagation();
    if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId);
    container.classList.remove("is-dragging");
    map.dragPan.enable();
    drag = null;
    state.commitPreview();
  };

  // A click on empty map (not a pan) clears the selection.
  const onClick = (e: { originalEvent: MouseEvent }) => {
    if (!pressedOnObject && !deps.routeEditing() && !isTyping(document.activeElement)) state.select(null);
    pressedOnObject = false;
    void e;
  };

  // Dropping an asset card from the Library onto the map.
  const onDragOver = (e: DragEvent) => {
    if (!deps.editing() || !e.dataTransfer?.types.includes(ASSET_DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    viewport.dataset.dropping = "true";
  };
  const onDragLeave = (e: DragEvent) => {
    if (!viewport.contains(e.relatedTarget as Node | null)) delete viewport.dataset.dropping;
  };
  const onDrop = (e: DragEvent) => {
    const id = e.dataTransfer?.getData(ASSET_DRAG_TYPE);
    delete viewport.dataset.dropping;
    if (!id) return;
    e.preventDefault();
    const asset = deps.assetOf(id);
    if (!asset) return;
    const at = map.unproject([local(e).x, local(e).y]);
    deps.place(asset, { lng: at.lng, lat: at.lat });
  };

  // Keyboard editing of the selected object. Holding a key is one undo step (committed on key up).
  const onKeyDown = (e: KeyboardEvent) => {
    if (!deps.editing() || isTyping(e.target) || deps.dialogOpen()) return;
    // Route points handle their own keys (Delete removes the point, not the object).
    if (e.target instanceof HTMLElement && e.target.closest(".route-pin")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape" && deps.buildingTool.active()) { e.preventDefault(); deps.buildingTool.exit(); return; }
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) state.redo(); else state.undo(); return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); state.redo(); return; }
    const o = state.selected;
    if (!o) return;
    // A locked object is part of the map: keys only deselect or copy it, never move, turn or delete it.
    if (o.locked) {
      if (e.key === "Escape") { e.preventDefault(); state.select(null); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); state.duplicate(o.id); }
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    // Arrows move relative to the screen: "up" is away from the camera.
    const bearing = (map.getBearing() * Math.PI) / 180;
    const nudge = (right: number, forward: number) => {
      const east = right * Math.cos(bearing) + forward * Math.sin(bearing);
      const north = -right * Math.sin(bearing) + forward * Math.cos(bearing);
      state.preview(o.id, offsetMetres(o.lng, o.lat, east * step, north * step));
    };
    let handled = true;
    switch (e.key) {
      case "ArrowUp": nudge(0, 1); break;
      case "ArrowDown": nudge(0, -1); break;
      case "ArrowLeft": nudge(-1, 0); break;
      case "ArrowRight": nudge(1, 0); break;
      case "PageUp": state.preview(o.id, { altitude: o.altitude + step }); break;
      case "PageDown": state.preview(o.id, { altitude: o.altitude - step }); break;
      case "q": case "Q": state.preview(o.id, { heading: o.heading - 15 }); break;
      case "e": case "E": state.preview(o.id, { heading: o.heading + 15 }); break;
      case "Delete": case "Backspace": deps.remove(o.id); break;
      case "Escape": state.select(null); break;
      case "+": case "=": state.preview(o.id, { scale: o.scale * 1.1 }); break;
      case "-": case "_": state.preview(o.id, { scale: o.scale / 1.1 }); break;
      default:
        if (mod && e.key.toLowerCase() === "d") state.duplicate(o.id);
        else handled = false;
    }
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  };
  const onKeyUp = () => state.commitPreview();

  container.addEventListener("pointerdown", onPointerDown, true);
  container.addEventListener("pointermove", onPointerMove, true);
  container.addEventListener("pointerup", endDrag, true);
  container.addEventListener("pointercancel", endDrag, true);
  map.on("click", onClick);
  viewport.addEventListener("dragover", onDragOver);
  viewport.addEventListener("dragleave", onDragLeave);
  viewport.addEventListener("drop", onDrop);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);

  return () => {
    container.removeEventListener("pointerdown", onPointerDown, true);
    container.removeEventListener("pointermove", onPointerMove, true);
    container.removeEventListener("pointerup", endDrag, true);
    container.removeEventListener("pointercancel", endDrag, true);
    map.off("click", onClick);
    viewport.removeEventListener("dragover", onDragOver);
    viewport.removeEventListener("dragleave", onDragLeave);
    viewport.removeEventListener("drop", onDrop);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("keyup", onKeyUp, true);
  };
}
