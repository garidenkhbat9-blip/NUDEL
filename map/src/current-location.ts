import { installMissionPoints } from './mission-points';
import type { CameraOptions, GeoJSONSource, Map } from 'maplibre-gl';
import type { Feature, LineString } from 'geojson';
import { ModuleLayer, localPosition, type LayerModule, type ModuleContext, type Origin } from 'maplibre-landmarks';
import { CanvasTexture, CircleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, MathUtils, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, RingGeometry, Shape, Sprite, SpriteMaterial,
  Vector3, type Camera } from 'three';
import { buildingHeight } from './buildings/building-style';
import { buildingsAt, createBuildingHighlight } from './current-building';
import { validFix, watchCurrentLocation, type LiveFix, type LiveLocationStatus, type RouteCoordinates } from './current-location-source';

/** How long the pin keeps easing (height, accuracy circle) after it moves. */
const LIVE_AFTER_MS = 2500;
const LAYER_ID = 'nudel-current-location';
const ROUTE_SOURCE_ID = 'nudel-recorded-route';
const ROUTE_LAYER_ID = 'nudel-recorded-route-line';
const PIN_PIXELS = 50;
const MARKER_MIN_ZOOM = 4;
const ACCURACY_COLOR = '#70E4C4';
type Coordinate = [number, number];

function roofHeight(map: Map, point: Coordinate, screen: ReturnType<Map['project']>) {
  let height = 0;
  for (const { properties } of buildingsAt(map, point, screen)) {
    // The renderer's default height is useful visually but is not roof evidence.
    if (![properties.render_height, properties.height].some(value => Number.isFinite(Number(value)) && Number(value) > 0)) continue;
    height = Math.max(height, buildingHeight(properties));
  }
  // Clear the rendered roof cap and, where present, its up-to-five-meter crown.
  return height ? height + (map.getLayer('runub-architecture') ? 5.2 : .18) : 0;
}

class LocationBeacon implements LayerModule {
  private context?: ModuleContext;
  private root = new Group();
  private pin = new Group();
  private body?: Mesh<ExtrudeGeometry, MeshStandardMaterial>;
  private ring?: Mesh<RingGeometry, MeshBasicMaterial>;
  private stem?: Mesh<CylinderGeometry, MeshBasicMaterial>;
  /** One unit is one meter, so its scale is the GPS accuracy radius. */
  private accuracyCircle = new Group();
  private accuracyFill?: Mesh<CircleGeometry, MeshBasicMaterial>;
  private accuracyEdge?: Mesh<RingGeometry, MeshBasicMaterial>;
  private radius = 0;
  private indoors = false;
  private pinHeight = 1;
  private accuracy = Infinity;
  private roof = 0;
  private roofTarget = 0;
  private nextRoofSample = 0;
  private lastFrame = 0;
  /** The pin animates (gliding to a fix, settling) until then; at rest the map is not redrawn for it. */
  private liveUntil = 0;
  private cameraPoint = new Vector3();
  private cameraOrientation = new Matrix4();
  private halo?: Sprite;
  private texture?: CanvasTexture;
  private target: Coordinate | null = null;
  private from: Coordinate = [0, 0];
  private started = 0;
  private duration = 700;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');

  onAdd(context: ModuleContext) {
    this.context = context;
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(-.45, .8, -1.05, 1.35, -1.05, 2.05);
    shape.bezierCurveTo(-1.05, 3.45, 1.05, 3.45, 1.05, 2.05);
    shape.bezierCurveTo(1.05, 1.35, .45, .8, 0, 0);
    const hole = new Path();
    hole.absarc(0, 2.1, .40, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geometry = new ExtrudeGeometry(shape, { depth: .32, bevelEnabled: true,
      bevelSegments: 2, steps: 1, bevelSize: .08, bevelThickness: .08, curveSegments: 12 });
    geometry.translate(0, 0, -.16);
    geometry.computeBoundingBox();
    this.pinHeight = geometry.boundingBox!.max.y - geometry.boundingBox!.min.y;
    this.body = new Mesh(geometry, new MeshStandardMaterial({ color: '#ffd34d',
      emissive: '#ffba24', emissiveIntensity: .65, metalness: .25, roughness: .3,
      transparent: true, depthTest: false, depthWrite: false }));
    this.body.renderOrder = 2;
    this.pin.add(this.body);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255,207,65,.55)');
      gradient.addColorStop(.4, 'rgba(255,190,32,.22)');
      gradient.addColorStop(1, 'rgba(255,180,20,0)');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
      this.texture = new CanvasTexture(canvas);
      this.halo = new Sprite(new SpriteMaterial({ map: this.texture, transparent: true,
        depthTest: false, depthWrite: false, toneMapped: false }));
      this.root.add(this.halo);
    }
    this.ring = new Mesh(new RingGeometry(.85, 1.02, 40), new MeshBasicMaterial({
      color: '#ffdc70', opacity: .5, transparent: true, side: DoubleSide,
      depthTest: false, depthWrite: false, toneMapped: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = .05;
    this.ring.renderOrder = 1;
    this.stem = new Mesh(new CylinderGeometry(1, 1, 1, 6), new MeshBasicMaterial({
      color: '#ffdc70', opacity: .32, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    // Depth-tested, unlike the pin: buildings standing on the circle cover it.
    const accuracyMaterial = { color: ACCURACY_COLOR, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false };
    this.accuracyFill = new Mesh(new CircleGeometry(1, 64), new MeshBasicMaterial(accuracyMaterial));
    this.accuracyEdge = new Mesh(new RingGeometry(.97, 1, 64), new MeshBasicMaterial(accuracyMaterial));
    this.accuracyCircle.add(this.accuracyFill, this.accuracyEdge);
    this.accuracyCircle.rotation.x = -Math.PI / 2;
    this.accuracyCircle.position.y = .04;
    this.root.add(this.accuracyCircle, this.pin, this.ring, this.stem);
    this.root.visible = false;
    context.scene.add(this.root);
    context.scene.onBeforeRender = (_renderer, _scene, camera) => this.placeVisual(camera);
  }
  update() { this.context?.requestRepaint(); }
  setIndoors(indoors: boolean) {
    this.indoors = indoors;
    this.liveUntil = Math.max(this.liveUntil, performance.now() + LIVE_AFTER_MS);
    this.context?.requestRepaint();
  }
  setFix(fix: LiveFix | null) {
    if (fix) {
      const now = performance.now();
      this.accuracy = fix.accuracy;
      const previous = this.target;
      const origin = previous ?? [fix.longitude, fix.latitude];
      // Interpolate across the short side of the antimeridian.
      const longitude = fix.longitude + 360 * Math.round((origin[0] - fix.longitude) / 360);
      if (!previous || previous[0] !== longitude || previous[1] !== fix.latitude) {
        this.from = this.coordinate(now) ?? [longitude, fix.latitude];
        this.target = [longitude, fix.latitude];
        this.started = now;
        this.duration = 650 + fix.accuracy * 8;
        this.liveUntil = now + this.duration + LIVE_AFTER_MS;
      }
    } else {
      this.target = null;
      this.radius = 0;
      this.roof = this.roofTarget = this.nextRoofSample = this.lastFrame = 0;
    }
    this.context?.requestRepaint();
  }
  private coordinate(now: number): Coordinate | null {
    if (!this.target) return null;
    const t = this.reduced.matches ? 1 : Math.min(1, (now - this.started) / this.duration);
    const blend = t * t * (3 - 2 * t);
    return [this.from[0] + (this.target[0] - this.from[0]) * blend,
      this.from[1] + (this.target[1] - this.from[1]) * blend];
  }
  place(origin: Origin) {
    const map = this.context!.map;
    const now = performance.now();
    const point = this.coordinate(now);
    this.root.visible = !!point && !document.hidden && map.getZoom() > MARKER_MIN_ZOOM;
    if (!point || !this.root.visible) return;
    // Select the nearest wrapped world, then reproject every frame as the map origin moves.
    point[0] += 360 * Math.round((map.getCenter().lng - point[0]) / 360);
    const screen = map.project(point);
    const canvas = map.getCanvas();
    this.root.visible = screen.x >= -80 && screen.y >= -80
      && screen.x <= canvas.clientWidth + 80 && screen.y <= canvas.clientHeight + 80;
    if (!this.root.visible) return;
    this.root.position.set(...localPosition(origin, point));
    this.root.position.y = map.queryTerrainElevation(point) ?? 0;
    // A weak fix cannot establish which footprint contains the user. Query
    // at most twice a second and ease height changes at footprint/tile edges.
    if (this.accuracy > 25) this.roofTarget = 0;
    else if (now >= this.nextRoofSample) {
      this.roofTarget = roofHeight(map, point, screen);
      this.nextRoofSample = now + 500;
    }
    const delta = this.lastFrame ? now - this.lastFrame : Infinity;
    this.lastFrame = now;
    this.radius += (this.accuracy - this.radius) * (this.reduced.matches ? 1 : 1 - Math.exp(-delta / 250));
    this.roof += (this.roofTarget - this.roof) * (this.reduced.matches ? 1 : 1 - Math.exp(-delta / 180));
  }
  private placeVisual(camera: Camera) {
    if (!this.root.visible || !this.body || !this.ring || !this.stem || !this.context
      || !this.accuracyFill || !this.accuracyEdge) return;
    const view = camera.matrixWorldInverse.elements;
    const upScale = Math.hypot(view[1], view[5], view[9]);
    const height = this.context.map.getCanvas().clientHeight;
    const perDepth = 2 / (height * camera.projectionMatrix.elements[5] * upScale);
    const anchor = this.root.position;
    const groundDepth = -this.cameraPoint.copy(anchor).applyMatrix4(camera.matrixWorldInverse).z;
    if (!(groundDepth > 0) || !(perDepth > 0) || !Number.isFinite(perDepth)) { this.root.visible = false; return; }
    const groundScale = groundDepth * perDepth;
    const seconds = this.reduced.matches ? 0 : this.lastFrame / 1000;
    const hover = Math.max(.7, Math.min(4, groundScale * 6));
    this.pin.position.y = this.roof + hover + Math.sin(seconds * 1.7) * hover * .14;
    const pinDepth = -this.cameraPoint.copy(anchor).add(this.pin.position).applyMatrix4(camera.matrixWorldInverse).z;
    if (!(pinDepth > 0)) { this.root.visible = false; return; }
    const pinScale = pinDepth * perDepth;
    const distanceScale = Math.max(groundScale, pinScale);
    const zoom = this.context.map.getZoom();
    const visibility = MathUtils.smoothstep(zoom, MARKER_MIN_ZOOM, 9)
      * (1 - MathUtils.smoothstep(distanceScale, 60, 120));
    if (!(visibility > 0)) { this.root.visible = false; return; }

    const effects = visibility * MathUtils.smoothstep(zoom, 9, 13)
      * (1 - MathUtils.smoothstep(distanceScale, 12, 40));
    const pixels = MathUtils.lerp(20, PIN_PIXELS, visibility);
    // Bound both projected size and world geometry before it reaches the renderer.
    this.pin.scale.setScalar(Math.min(pinScale * pixels / this.pinHeight, 240));
    this.body.material.opacity = visibility;
    this.body.material.emissiveIntensity = .25 + .4 * effects;
    // Use camera up to keep the extruded silhouette legible at steep pitch.
    this.pin.quaternion.setFromRotationMatrix(this.cameraOrientation.extractRotation(camera.matrixWorld));
    this.pin.rotateY(Math.sin(seconds * .45) * .35);
    this.stem.visible = effects > 0;
    // Indoors the building itself is lit, and its walls would cut through the ring.
    this.ring.visible = effects > 0 && !this.indoors;
    const circle = visibility * MathUtils.smoothstep(zoom, 12, 14);
    this.accuracyCircle.visible = circle > 0 && this.radius > 0;
    this.accuracyCircle.scale.setScalar(Math.max(this.radius, .01));
    this.accuracyFill.material.opacity = .12 * circle;
    this.accuracyEdge.material.opacity = .55 * circle;
    this.ring.scale.setScalar(Math.min(groundScale * 12, 144));
    this.ring.material.opacity = .5 * effects;
    this.stem.position.y = this.pin.position.y / 2;
    const stemRadius = Math.min(groundScale * .8, 10);
    this.stem.scale.set(stemRadius, this.pin.position.y, stemRadius);
    this.stem.material.opacity = .32 * effects;
    if (this.halo) {
      this.halo.visible = effects > 0;
      const haloSize = Math.min(pinScale * 78, 400);
      this.halo.scale.set(haloSize, haloSize, 1);
      this.halo.position.set(0, 2 * this.pin.scale.x, 0).applyQuaternion(this.pin.quaternion).add(this.pin.position);
      this.halo.material.opacity = effects * (.64 + Math.sin(seconds * 2) * .10);
    }
    this.root.updateMatrixWorld(true);
  }
  // Each animation frame redraws the whole 3D map: only while the pin is actually moving.
  frame() { return this.root.visible && !this.reduced.matches && performance.now() < this.liveUntil ? 50 : false; }
  onRemove() {
    this.root.removeFromParent();
    this.root.traverse(object => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    this.halo?.material.dispose(); this.texture?.dispose();
    this.context = undefined;
  }
}

/** One subscription per map, retained across style changes; no new canvas or RAF loop. */
export function installCurrentLocation(
  map: Map,
  showStatus: (message: string) => void,
  recenterView: Required<Pick<CameraOptions, 'zoom' | 'pitch' | 'bearing'>>,
  onTerritory?: (cells: string[], fresh: string[], others?: string[]) => void,
  onHostConnected?: (post: (message: object) => void) => void,
) {
  let beacon: LocationBeacon | undefined;
  let layer: ModuleLayer | undefined;
  let latest: LiveFix | null = null;
  let centered = false;
  let styleReady = map.isStyleLoaded();
  let fixStatus: LiveLocationStatus = 'inactive';
  let recordedRoute: RouteCoordinates = [];
  let indoors = false;
  const building = createBuildingHighlight(map, inside => { indoors = inside; beacon?.setIndoors(inside); });

  function routeData(): Feature<LineString> {
    return {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: recordedRoute.map(([longitude, latitude]) => [longitude, latitude]),
      },
    };
  }
  function renderRoute() {
    if (!styleReady) return;
    if (recordedRoute.length < 2) {
      const source = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;
      source?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    if (!map.getSource(ROUTE_SOURCE_ID)) {
      map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: routeData() });
      const firstLabel = map.getStyle().layers.find(layer => layer.type === 'symbol')?.id;
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#70E1BD',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 14, 5, 18, 8],
          'line-opacity': 0.95,
          'line-blur': 0.2,
        },
      }, firstLabel);
    } else {
      (map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource).setData(routeData());
    }
    if (!centered) {
      let west = Infinity;
      let east = -Infinity;
      let south = Infinity;
      let north = -Infinity;
      for (const [longitude, latitude] of recordedRoute) {
        west = Math.min(west, longitude);
        east = Math.max(east, longitude);
        south = Math.min(south, latitude);
        north = Math.max(north, latitude);
      }
      const padding = 0.00015;
      map.fitBounds([
        [west - padding, south - padding],
        [east + padding, north + padding],
      ], { padding: 48, maxZoom: 17, duration: 700 });
      centered = true;
    }
  }

  function centerOnFix(fix: LiveFix, view?: typeof recenterView) {
    centered = true;
    const center: Coordinate = [fix.longitude, fix.latitude];
    if (view && (Math.abs(map.getZoom() - view.zoom) > 4 || !map.getBounds().contains(center))) {
      // Let MapLibre scale the flight path for distant moves and replace any in-progress transition.
      map.flyTo({ ...view, center, duration: 1400 });
    } else {
      map.easeTo({ ...view, center, duration: 900 });
    }
  }
  function attach() {
    if (!styleReady || !latest) return;
    if (!map.getLayer(LAYER_ID)) {
      // setStyle does not reliably call custom-layer onRemove.
      layer?.onRemove();
      beacon = new LocationBeacon();
      layer = new ModuleLayer(LAYER_ID, beacon);
      map.addLayer(layer);
      beacon.setFix(latest);
      beacon.setIndoors(indoors);
    }
    if (!centered) centerOnFix(latest);
  }
  function styleLoading() { if (!map.isStyleLoaded()) styleReady = false; }
  function styleLoaded() { styleReady = true; building.styleLoaded(); attach(); renderRoute(); }
  map.on('styledataloading', styleLoading);
  map.on('style.load', styleLoaded);
  const location = watchCurrentLocation((fix, status) => {
    latest = fix;
    beacon?.setFix(fix);
    if (status === 'poor-accuracy' && fixStatus !== status) {
      showStatus('GPS accuracy is low');
    }
    fixStatus = status;
    attach();
    building.setFix(fix);
  }, coordinates => {
    recordedRoute = coordinates;
    renderRoute();
  }, onTerritory, onHostConnected, installMissionPoints(map));
  function dispose() {
    location.stop();
    building.dispose();
    layer?.onRemove();
    map.off('styledataloading', styleLoading);
    map.off('style.load', styleLoaded);
    window.removeEventListener('pagehide', pageHidden);
  }
  function pageHidden(event: PageTransitionEvent) { if (!event.persisted) dispose(); }
  map.once('remove', dispose);
  window.addEventListener('pagehide', pageHidden);
  return function recenter() {
    if (validFix(latest)) centerOnFix(latest, recenterView);
    else showStatus('Location unavailable');
  };
}
