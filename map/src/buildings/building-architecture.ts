import type {
  MapGeoJSONFeature,
  MapSourceDataEvent,
} from "maplibre-gl";
import {
  ExtrudeGeometry,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  type BufferGeometry,
  Group,
  HemisphereLight,
  type Material,
  Float32BufferAttribute,
  Color,
} from "three";
import {
  ModuleLayer,
  localPosition,
  originAt,
  viewStateOf,
  type LayerModule,
  type ModuleContext,
  type Origin,
  type ViewState,
} from "maplibre-landmarks";
import { buildingHeight, buildingBase, materialIndex, buildingSeed, buildingTier, buildingVariant } from "./building-style";
import { ENVIRONMENT_THEMES } from "../environment-theme";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createFacadeMaterial, facadeGeometry, setFacadePalette } from "./building-facades";
import { BUILDING_LOD, buildingDetailWeights, crownInRange } from "./building-lod";
import { facadeRing } from "./building-geometry";

type BuildingFeature = Pick<MapGeoJSONFeature, "geometry" | "properties" | "id"> & { sourceLayer?: string };

/** Facades are prepared this far beyond the screen edge, before they scroll in. */
const DISCOVERY_BUFFER_PX = 256;
/** Quiet time after the last tile arrival before facades are looked for, and the longest wait. */
const QUEUE_QUIET_MS = 150;
const QUEUE_MAX_MS = 600;
/** While moving, off-screen retained facades beyond this count may be released. */
const MOTION_RETAIN_LIMIT = 1500;

type BuildingArchetype =
  | "future-home"
  | "neo-apartment"
  | "sky-garden"
  | "crystal"
  | "orbit"
  | "commercial"
  | "civic";

type VisualMode = "neon";
type Phase = "day" | "night";

export interface BuildingPalette {
  visualMode: VisualMode;
  phase: Phase;
}

interface BuildingFootprint {
  key: string;
  rings: number[][][][];
  /** The map tile the footprint was read from: its edges along the tile's cut are not walls. */
  tile?: { z: number; x: number; y: number };
  center: [number, number];
  width: number;
  depth: number;
  compactness: number;
  rotation: number;
  area: number;
  height: number;
  base: number;
  archetype: BuildingArchetype;
  paletteIndex: number;
  crown: boolean;
  seed: number;
  variant: number;
  tier: "low" | "mid" | "high";
}

const BUILDING_TILE_MAX_ZOOM = 14;

interface BuildingTier {
  from: number;
  to: number;
  scale: number;
  offsetX: number;
  offsetZ: number;
}

interface CachedBuildingGeometry {
  body?: BufferGeometry;
  trim?: BufferGeometry;
  facade: BufferGeometry;
  crownAttempted?: boolean;
}

// Low pavilions on mid-rise roofs; taller buildings get a broader stepped crown.
// Proportions follow architecture rather than a random decorative silhouette.
function tiersFor(building: BuildingFootprint): BuildingTier[] {
  if (building.height < 45 || building.archetype === "civic") {
    return [{ from: 0, to: 1, scale: 0.74 + building.variant * 0.035, offsetX: 0, offsetZ: 0 }];
  }
  const taper = (building.archetype === "crystal" ? 0.60 : 0.66) + building.variant * 0.035;
  return [
    { from: 0, to: 0.68, scale: 0.86, offsetX: 0, offsetZ: 0 },
    { from: 0.68, to: 1, scale: taper, offsetX: 0, offsetZ: 0 },
  ];
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * The same real building arrives with different coordinates from tiles of
 * another zoom, and so with another key. Its identity is the key without the
 * coordinate hash and count; together with an overlapping position it marks
 * one building, so it is never shown twice nor faded in again.
 */
function buildingIdentity(key: string): string {
  const parts = key.split(":");
  return [parts[0], ...parts.slice(3)].join(":");
}

function sameBuilding(a: BuildingFootprint, b: BuildingFootprint): boolean {
  if (a.key === b.key) return true;
  if (buildingIdentity(a.key) !== buildingIdentity(b.key)) return false;
  const reach = Math.max(a.width, a.depth, b.width, b.depth) * 0.5 + 2;
  return Math.hypot(...localPosition(originAt(a.center), b.center)) < reach;
}

/** The previous building, if any, that `building` is a new tile version of. */
function predecessorOf(building: BuildingFootprint, previous: Map<string, BuildingFootprint[]>) {
  return previous.get(buildingIdentity(building.key))?.find(candidate => sameBuilding(candidate, building));
}

function byIdentity(buildings: Iterable<BuildingFootprint>) {
  const index = new Map<string, BuildingFootprint[]>();
  for (const building of buildings) {
    const identity = buildingIdentity(building.key);
    index.set(identity, [...(index.get(identity) ?? []), building]);
  }
  return index;
}

export function coordinateKey(feature: BuildingFeature): string {
  if (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon") {
    return `${feature.sourceLayer ?? "building"}:${feature.geometry.type}`;
  }
  const coordinates = JSON.stringify(feature.geometry.coordinates);
  const properties = feature.properties ?? {};
  // Geometry can be identical while a tile refresh changes its height or use.
  return `${feature.sourceLayer ?? "building"}:${stableHash(coordinates).toString(16)}:${coordinates.length}:${buildingHeight(properties)}:${buildingBase(properties)}:${materialIndex(properties)}:${buildingSeed(properties, feature.id)}`;
}

function polygonsOf(feature: BuildingFeature): number[][][][] {
  const geometry = feature.geometry;
  if (geometry.type === "Polygon") return [geometry.coordinates as number[][][]];
  if (geometry.type === "MultiPolygon") return geometry.coordinates as number[][][][];
  return [];
}

function ringsForShape(polygon: number[][][]): number[][][] {
  return polygon.map(facadeRing);
}

/**
 * Zoomed in, MapLibre cuts the zoom-14 building data into many small tiles (plus a 1/32 tile
 * buffer). The cut runs through buildings, and windows along it floated inside them and over
 * streets. An edge lying on the cut (both ends on a tile line, its buffer line included) is no
 * wall: it gets no windows.
 */
function tileCutEdges(rings: number[][][], tile?: { z: number; x: number; y: number }) {
  if (!tile) return undefined;
  const n = 2 ** tile.z;
  const lines = (t: number) => [t - 1 / 32, t, t + 1, t + 1 + 1 / 32];
  const xs = lines(tile.x), ys = lines(tile.y);
  const onLine = (v: number, list: number[]) => list.findIndex(line => Math.abs(v - line) < 1e-3);
  const toTile = ([longitude, latitude]: number[]) => {
    const radians = latitude * Math.PI / 180;
    return [(longitude + 180) / 360 * n, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * n];
  };
  const tiled = rings.map(ring => ring.map(toTile));
  return (ringIndex: number, edgeIndex: number) => {
    const ring = tiled[ringIndex];
    if (!ring) return false;
    const a = ring[edgeIndex], b = ring[(edgeIndex + 1) % ring.length];
    const ax = onLine(a[0], xs), ay = onLine(a[1], ys);
    return (ax >= 0 && ax === onLine(b[0], xs)) || (ay >= 0 && ay === onLine(b[1], ys));
  };
}

function touchesBuildingTileBoundary(feature: BuildingFeature): boolean {
  const tileCount = 2 ** BUILDING_TILE_MAX_ZOOM;
  for (const polygon of polygonsOf(feature)) {
    for (const ring of ringsForShape(polygon)) {
      for (const [longitude, latitude] of ring) {
        const x = (longitude + 180) / 360 * tileCount;
        const radians = latitude * Math.PI / 180;
        const y = (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * tileCount;
        if (
          Math.abs(x - Math.round(x)) < 0.02
          || Math.abs(y - Math.round(y)) < 0.02
        ) return true;
      }
    }
  }
  return false;
}

function pointInRing(point: [number, number], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const crosses = (yi > point[1]) !== (yj > point[1])
      && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function footprintCenter(ring: number[][]): [number, number] {
  const xs = ring.map((point) => point[0]);
  const ys = ring.map((point) => point[1]);
  const boundsCenter: [number, number] = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  if (pointInRing(boundsCenter, ring)) return boundsCenter;

  let areaFactor = 0;
  let longitude = 0;
  let latitude = 0;
  for (let index = 0; index < ring.length; index++) {
    const next = (index + 1) % ring.length;
    const cross = ring[index][0] * ring[next][1] - ring[next][0] * ring[index][1];
    areaFactor += cross;
    longitude += (ring[index][0] + ring[next][0]) * cross;
    latitude += (ring[index][1] + ring[next][1]) * cross;
  }
  if (Math.abs(areaFactor) > 1e-12) {
    const centroid: [number, number] = [
      longitude / (3 * areaFactor),
      latitude / (3 * areaFactor),
    ];
    if (pointInRing(centroid, ring)) return centroid;
  }

  const mean: [number, number] = [
    xs.reduce((sum, value) => sum + value, 0) / xs.length,
    ys.reduce((sum, value) => sum + value, 0) / ys.length,
  ];
  for (const weight of [0.5, 0.25, 0.125, 0.0625]) {
    const candidate: [number, number] = [
      boundsCenter[0] * (1 - weight) + mean[0] * weight,
      boundsCenter[1] * (1 - weight) + mean[1] * weight,
    ];
    if (pointInRing(candidate, ring)) return candidate;
  }
  return [ring[0][0], ring[0][1]];
}

function classifyArchetype(
  feature: BuildingFeature,
  height: number,
  area: number,
  compactness: number
): BuildingArchetype {
  const properties = feature.properties ?? {};
  const building = String(properties.building ?? properties.class ?? "").toLowerCase();
  const use = String(properties.use ?? properties.amenity ?? properties.shop ?? "").toLowerCase();

  if (/civic|public|church|mosque|temple|school|hospital|government|library|museum/.test(`${building} ${use}`)) {
    return "civic";
  }
  if (/commercial|retail|office|industrial|warehouse|shop/.test(`${building} ${use}`)) {
    return "commercial";
  }
  if (height >= 65) return "crystal";
  if (compactness > 0.9 && area > 900 && height >= 45) return "orbit";
  if (height >= 30) return "sky-garden";
  if (height >= 13) return "neo-apartment";
  if (building === "apartments" || building === "residential") {
    return "neo-apartment";
  }
  return "future-home";
}

function buildFootprint(
  feature: BuildingFeature,
  anchorOrigin: Origin,
  key: string
): BuildingFootprint | undefined {
  const polygons = polygonsOf(feature);
  const outer = polygons[0]?.[0];
  if (!outer || outer.length < 4) return undefined;
  const openOuter = ringsForShape(polygons[0])[0];
  if (!openOuter || openOuter.length < 3) return undefined;

  const center = footprintCenter(openOuter);
  const localRing = openOuter.map((point) => localPosition(anchorOrigin, [point[0], point[1]]));
  let area = 0;
  let longestEdge = 0;
  let rotation = 0;
  for (let index = 0; index < localRing.length; index++) {
    const current = localRing[index];
    const next = localRing[(index + 1) % localRing.length];
    area += current[0] * next[2] - next[0] * current[2];
    const dx = next[0] - current[0];
    const dz = next[2] - current[2];
    const edgeLength = Math.hypot(dx, dz);
    if (edgeLength > longestEdge) {
      longestEdge = edgeLength;
      rotation = -Math.atan2(dz, dx);
    }
  }
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const oriented = localRing.map((point) => ({
    x: cosine * point[0] - sine * point[2],
    z: sine * point[0] + cosine * point[2],
  }));
  const width = Math.max(...oriented.map((point) => point.x))
    - Math.min(...oriented.map((point) => point.x));
  const depth = Math.max(...oriented.map((point) => point.z))
    - Math.min(...oriented.map((point) => point.z));
  if (!Number.isFinite(width + depth) || width <= 0 || depth <= 0) return undefined;

  area = Math.abs(area) / 2;
  const compactness = Math.min(area / (width * depth), 1);
  const properties = feature.properties ?? {};
  const height = buildingHeight(properties);
  const base = buildingBase(properties);

  const { _z: z, _x: x, _y: y } = feature as BuildingFeature & { _z?: number; _x?: number; _y?: number };
  return {
    key,
    rings: polygons,
    tile: Number.isInteger(z) && Number.isInteger(x) && Number.isInteger(y) ? { z: z!, x: x!, y: y! } : undefined,
    center,
    width,
    depth,
    compactness,
    rotation,
    area,
    height: Math.max(height, base + 3),
    base,
    archetype: classifyArchetype(feature, height, area, compactness),
    paletteIndex: materialIndex(properties, feature.id),
    crown: height >= 30 && safeCrown(feature),
    seed: buildingSeed(properties, feature.id),
    variant: buildingVariant(properties, feature.id),
    tier: buildingTier(properties),
  };
}

function polygonShape(polygon: number[][][], origin: Origin): Shape | undefined {
  const rings = ringsForShape(polygon);
  const outer = rings[0];
  if (!outer || outer.length < 3) return undefined;
  const toShapePoint = (point: number[]) => {
    const local = localPosition(origin, [point[0], point[1]]);
    return [local[0], -local[2]] as const;
  };
  const shape = new Shape();
  const first = toShapePoint(outer[0]);
  shape.moveTo(first[0], first[1]);
  for (const point of outer.slice(1)) {
    const local = toShapePoint(point);
    shape.lineTo(local[0], local[1]);
  }
  shape.closePath();
  for (const ring of rings.slice(1)) {
    if (ring.length < 3) continue;
    const hole = new Path();
    const start = toShapePoint(ring[0]);
    hole.moveTo(start[0], start[1]);
    for (const point of ring.slice(1)) {
      const local = toShapePoint(point);
      hole.lineTo(local[0], local[1]);
    }
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

function polygonCenter(
  polygon: number[][][],
  origin: Origin
): [number, number, number] | undefined {
  const outer = ringsForShape(polygon)[0];
  return outer && outer.length >= 3
    ? localPosition(origin, footprintCenter(outer))
    : undefined;
}

function extrudedTier(
  polygon: number[][][],
  origin: Origin,
  center: [number, number, number],
  tier: BuildingTier,
  height: number,
  base: number,
  rimWidth = 0
): BufferGeometry | undefined {
  const shape = polygonShape(polygon, origin);
  if (!shape) return undefined;
  if (rimWidth > 0) {
    // A narrow perimeter in meters, never a luminous filled roof slab.
    const points = shape.getPoints();
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const inset = Math.max(0.8, 1 - 2 * rimWidth / (span * tier.scale));
    const hole = new Path();
    points.forEach((point, index) => {
      const x = center[0] + (point.x - center[0]) * inset;
      const y = -center[2] + (point.y + center[2]) * inset;
      if (index === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    });
    hole.closePath();
    shape.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.06, (tier.to - tier.from) * height),
    bevelEnabled: false,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.scale(tier.scale, 1, tier.scale);
  geometry.translate(
    center[0] * (1 - tier.scale) + tier.offsetX,
    base + tier.from * height,
    center[2] * (1 - tier.scale) + tier.offsetZ
  );
  return geometry;
}

function validGeometry(geometry: BufferGeometry): boolean {
  const positions = geometry.getAttribute("position");
  if (!positions || positions.count < 12) return false;
  for (let index = 0; index < positions.count; index++) {
    if (
      !Number.isFinite(positions.getX(index))
      || !Number.isFinite(positions.getY(index))
      || !Number.isFinite(positions.getZ(index))
    ) return false;
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry.boundingBox !== null
    && geometry.boundingSphere !== null
    && geometry.boundingSphere.radius > 0
    && Number.isFinite(geometry.boundingSphere.radius);
}

// Scaling a concave footprint can put a crown outside the roof or across a courtyard.
// Those buildings retain their native cap and procedural facade treatment.
function safeCrown(feature: BuildingFeature): boolean {
  if (feature.geometry.type !== "Polygon" || feature.geometry.coordinates.length !== 1) return false;
  const ring = ringsForShape(feature.geometry.coordinates)[0];
  if (ring.length < 3 || ring.length > 32) return false;
  let winding = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], c = ring[(i + 2) % ring.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-16) continue;
    if (winding && winding !== Math.sign(cross)) return false;
    winding = Math.sign(cross);
  }
  return winding !== 0 && !touchesBuildingTileBoundary(feature);
}

class BuildingArchitectureModule implements LayerModule {
  private context?: ModuleContext;
  private root = new Group();
  private anchor: [number, number] = [0, 0];
  private cache = new Map<string, CachedBuildingGeometry>();
  private footprints = new Map<string, BuildingFootprint | null>();
  private selected = new Map<string, BuildingFootprint>();
  private selectedCrowns = new Set<string>();
  private births = new Map<string, number>();
  private fadeUntil = 0;
  private roofWeight = { value: 0 };
  private clock = { value: 0 };
  // Six material families share ONE crown batch and one trim batch. A stable
  // per-vertex family index selects uniform colors; switching themes only updates
  // these colors, never the cached geometry or the set of material instances.
  private roofColors = { value: ENVIRONMENT_THEMES["neon-day"].families.map(family => new Color(family.roof)) };
  private accentColors = { value: ENVIRONMENT_THEMES["neon-day"].families.map(family => new Color(family.accent)) };
  private roofEmission = { value: 0 };
  private trimEmission = { value: 0 };
  private materials = [new MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 })];
  private trim = new MeshStandardMaterial({ roughness: 0.48, metalness: 0.12 });
  private facade = createFacadeMaterial();
  private diagnosticDetails = { windows: true, roofs: true };
  private fillLight = new HemisphereLight();
  private timer?: ReturnType<typeof setTimeout>;
  private generationFrame?: number;
  private disposePending?: () => void;
  private pendingRoot?: Group;
  private generation = 0;
  private signature = "";
  private updating = false;
  private pending = false;
  private dirty = true;
  private awaitingRender = false;
  private lastView = "";
  private shadersReady = false;
  private stats = {
    buildings: 0, detailed: 0, crowns: 0, facadeWalls: 0, drawCalls: 0, triangles: 0,
    tiers: { low: 0, mid: 0, high: 0 }, fallback: 0, crownFallback: 0,
    cpuMs: 0, queryMs: 0, maxBatchMs: 0, readyMs: 0, cacheHits: 0, updates: 0,
  };

  constructor(palette: BuildingPalette) {
    // Tiny crown meshes fade independently; native building bodies stay opaque.
    for (const material of [...this.materials, this.trim]) {
      material.transparent = true;
      // Once a crown fragment is drawn it must occlude its rear faces and other
      // crowns. A merged transparent mesh cannot sort individual building faces.
      material.depthWrite = true;
      material.onBeforeCompile = shader => {
        shader.uniforms.uRoofWeight = this.roofWeight;
        shader.uniforms.uDetailTime = this.clock;
        shader.uniforms.uSurfacePalette = material === this.trim ? this.accentColors : this.roofColors;
        shader.uniforms.uSurfaceEmission = material === this.trim ? this.trimEmission : this.roofEmission;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", `
          #include <common>
          attribute float detailBorn;
          attribute float roofFamily;
          varying float vRoofFamily;
          varying float vDetailBorn, vDetailDistance;
        `).replace("#include <begin_vertex>", `
          #include <begin_vertex>
          vDetailBorn = detailBorn;
          vRoofFamily = roofFamily;
          vDetailDistance = length((modelMatrix * vec4(transformed, 1.0)).xz);
        `);
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
          #include <common>
          uniform float uRoofWeight, uDetailTime;
          uniform vec3 uSurfacePalette[6];
          uniform float uSurfaceEmission;
          varying float vRoofFamily;
          varying float vDetailBorn, vDetailDistance;
        `).replace("#include <color_fragment>", `
          #include <color_fragment>
          diffuseColor.rgb *= uSurfacePalette[int(vRoofFamily + 0.5)];
        `).replace("#include <emissivemap_fragment>", `
          #include <emissivemap_fragment>
          totalEmissiveRadiance = uSurfacePalette[int(vRoofFamily + 0.5)] * uSurfaceEmission;
        `).replace("#include <opaque_fragment>", `
          diffuseColor.a *= uRoofWeight
            * smoothstep(0.0, ${BUILDING_LOD.arrivalMs.toFixed(1)}, uDetailTime - vDetailBorn)
            * (1.0 - smoothstep(${BUILDING_LOD.distanceStart.toFixed(1)}, ${BUILDING_LOD.distanceEnd.toFixed(1)}, vDetailDistance));
          if (diffuseColor.a < 0.001) discard;
          #include <opaque_fragment>
        `);
      };
    }
    this.setPalette(palette);
  }

  private sourceData = (event: MapSourceDataEvent) => {
    // Individual vector-tile arrivals carry `tile` without sourceDataType.
    // Ignore idle/visibility notifications so our repaint cannot schedule itself.
    if (event.sourceId !== "openmaptiles" || (!event.tile && event.sourceDataType !== "content")) return;
    this.dirty = true;
    this.awaitingRender = true;
    // A late tile event can arrive after the map went idle. Ensure the frame
    // that releases awaitingRender actually runs, rather than leaving work stuck.
    this.context?.requestRepaint();
  };

  private rendered = () => {
    // Tile content events precede the frame that makes features queryable.
    if (!this.awaitingRender || this.context?.map.isMoving()) return;
    this.awaitingRender = false;
    this.dirty = true;
    this.queueUpdate();
  };


  private restored = () => {
    this.shadersReady = false;
    this.signature = "";
    this.dirty = true;
    this.queueUpdate();
  };

  private resized = () => {
    this.awaitingRender = true;
    this.dirty = true;
    this.context?.requestRepaint();
  };

  onAdd(context: ModuleContext): void {
    this.context = context;
    context.scene.add(this.root, this.fillLight);
    context.map.on("sourcedata", this.sourceData);
    context.map.on("render", this.rendered);
    context.map.on("resize", this.resized);
    context.map.getCanvas().addEventListener("webglcontextrestored", this.restored);
  }

  private queueFirst = 0;
  private queueUpdate(): void {
    // Coalesce tile arrivals without an idle -> query -> repaint -> idle loop. Tiles of a new area
    // arrive one by one: wait for a short quiet spell (at most QUEUE_MAX_MS) so one feature query
    // (10-80 ms on the page's thread) covers the burst instead of one query per tile.
    if (!this.context) return;
    const now = performance.now();
    if (this.timer === undefined) this.queueFirst = now;
    else clearTimeout(this.timer);
    const wait = Math.max(16, Math.min(QUEUE_QUIET_MS, this.queueFirst + QUEUE_MAX_MS - now));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.context) this.update(viewStateOf(this.context.map));
    }, wait);
  }

  update(view: ViewState): void {
    const context = this.context;
    // The rendered-feature query is one indivisible call (10-80 ms on large
    // screens), so a new query never starts mid-motion. Work already started
    // keeps running during motion, ~3 ms per frame, and the screen buffer
    // prepares facades before they scroll in.
    if (!context || context.map.isMoving() || view.zoom < BUILDING_LOD.prepareZoom) return;
    if (this.awaitingRender) return;
    if (!context.map.getLayer("runub-building-base")) return;
    if (context.map.getLayoutProperty("runub-architecture", "visibility") === "none") return;
    if (this.updating) { this.pending = true; return; }
    const canvas = context.map.getCanvas();
    const viewKey = `${view.center.join(",")}:${view.zoom}:${view.bearing}:${view.pitch}:${canvas.clientWidth}:${canvas.clientHeight}`;
    if (!this.dirty && viewKey === this.lastView) return;
    this.lastView = viewKey;
    this.dirty = false;
    const started = performance.now();
    const origin = originAt(view.center);
    const unique = new Map<string, BuildingFootprint>();
    // Query the visible native volumes, including their elevated roofs/walls.
    // Every visible footprint is eligible: no nearest-N, ID, distance, width,
    // compactness, tile-boundary or Polygon-only facade filter. A screen buffer
    // prepares details before they scroll in.
    const features = context.map.queryRenderedFeatures(
      [[-DISCOVERY_BUFFER_PX, -DISCOVERY_BUFFER_PX],
        [canvas.clientWidth + DISCOVERY_BUFFER_PX, canvas.clientHeight + DISCOVERY_BUFFER_PX]],
      { layers: ["runub-building-base"] });
    const queryMs = performance.now() - started;
    // If a tile is still uploading, retry after its next rendered frame.
    if (!features.length && !context.map.isSourceLoaded("openmaptiles")) {
      this.awaitingRender = true;
      return;
    }
    this.updating = true;
    this.pending = false;
    const version = ++this.generation;
    let cpuMs = queryMs;
    let maxBatchMs = 0;
    let featureIndex = 0;
    let discoveryFallback = 0;
    const discover = () => {
      this.generationFrame = undefined;
      if (!this.context || version !== this.generation) return;
      // At most ~3 ms per frame, moving or not.
      const batchStarted = performance.now();
      while (featureIndex < features.length && performance.now() - batchStarted < 3) {
        const feature = features[featureIndex++];
        const properties = feature.properties ?? {};
        // Low-rise bands are still completely faded out here; the native tint
        // and roof cap style them without preparing thousands of distant walls.
        if (view.zoom < BUILDING_LOD.roofStart && buildingTier(properties) === "low") continue;
        const key = coordinateKey(feature);
        if (unique.has(key)) continue;
        let building = this.footprints.get(key);
        if (building === undefined) {
          // A malformed feature must not abort discovery for the rest of the city.
          try { building = buildFootprint(feature, origin, key) ?? null; }
          catch { building = null; }
          this.footprints.set(key, building);
        }
        if (building) {
          unique.set(key, building);
        } else discoveryFallback++;
      }
      const duration = performance.now() - batchStarted;
      cpuMs += duration;
      maxBatchMs = Math.max(maxBatchMs, duration);
      if (featureIndex < features.length) {
        this.generationFrame = requestAnimationFrame(discover);
      } else {
        prepare();
      }
    };
    const prepare = () => {
      const selectionStarted = performance.now();
      const crownLimit = window.innerWidth < 700 ? 16 : 32;
      // A retained building whose newer tile version was just discovered is
      // replaced by it, never drawn twice.
      const discovered = byIdentity(unique.values());
      const replaced = (building: BuildingFootprint) => !!predecessorOf(building, discovered);
      // The rendered-feature query can drop a roof before its distance fade
      // ends (especially at a screen edge). Retain only the bounded previous
      // crown selection through the full fade; never expand facade discovery.
      for (const key of this.selectedCrowns) {
        const building = this.selected.get(key);
        if (building && !unique.has(key) && !replaced(building) && crownInRange(
          Math.hypot(...localPosition(origin, building.center)),
          Math.hypot(building.width, building.depth) * 0.5, true)) unique.set(key, building);
      }
      // A batch finished while the camera moves never drops a shown facade: it
      // only grows. Pruning to the visible city waits until the camera settles.
      const growOnly = context.map.isMoving();
      if (growOnly) {
        const retained = [...this.selected.values()]
          .filter(building => !unique.has(building.key) && !replaced(building));
        const room = Math.max(0, MOTION_RETAIN_LIMIT - unique.size);
        if (retained.length > room) {
          // Only past the bound, release the farthest; those are off-screen and
          // outside the discovery buffer, so nothing visible disappears.
          retained.sort((a, b) => Math.hypot(...localPosition(origin, a.center))
            - Math.hypot(...localPosition(origin, b.center)));
          retained.length = room;
        }
        for (const building of retained) unique.set(building.key, building);
      }
      // Ordinary facades cover all visible buildings; only optional crowns are
      // capped. Each facade wall stays two triangles even for a tall skyscraper.
      const candidates = [...unique.values()].map(building => ({
        building, distance: Math.hypot(...localPosition(origin, building.center)),
      }))
        // Small hysteresis prevents nearest-N churn while panning/zooming.
        .sort((a, b) => (a.distance - (this.selected.has(a.building.key) ? 120 : 0))
          - (b.distance - (this.selected.has(b.building.key) ? 120 : 0))
          || a.building.key.localeCompare(b.building.key))
        .map(item => item.building);
      const crownKeys = new Set(candidates.filter(building => building.crown
          && crownInRange(Math.hypot(...localPosition(origin, building.center)),
            Math.hypot(building.width, building.depth) * 0.5, this.selectedCrowns.has(building.key)))
        .sort((a, b) => Number(this.selectedCrowns.has(b.key)) - Number(this.selectedCrowns.has(a.key)))
        .slice(0, crownLimit).map(building => building.key));
      while (this.footprints.size > 1600) this.footprints.delete(this.footprints.keys().next().value!);
      const signature = candidates.map(building => building.key).sort().join("|")
        + ":crowns:" + [...crownKeys].sort().join("|");
      if (signature === this.signature) {
        this.updating = false;
        if (this.pending || this.dirty) this.queueUpdate();
        return;
      }
      const bodies: BufferGeometry[][] = this.materials.map(() => []);
      const trims: BufferGeometry[] = [];
      const facades: BufferGeometry[] = [];
      let index = 0;
      let detailed = 0;
      let cacheHits = 0;
      let crowns = 0;
      const tiers = { low: 0, mid: 0, high: 0 };
      let fallback = discoveryFallback;
      let crownFallback = 0;
      const renderedBuildings = new Map<string, BuildingFootprint>();
      const renderedCrowns = new Set<string>();
      const activeBirths = new Map<string, number>();
      const previous = byIdentity(this.selected.values());
      // A new tile version of a shown building keeps its age: no second fade-in.
      const inherited = (prefix: string, building: BuildingFootprint) => {
        if (this.births.has(`${prefix}${building.key}`)) return undefined;
        const predecessor = predecessorOf(building, previous);
        return predecessor ? this.births.get(`${prefix}${predecessor.key}`) : undefined;
      };
      const detailPart = (geometry: BufferGeometry, key: string, position: [number, number, number], family?: number, inheritedBorn?: number) => {
        const born = this.births.get(key) ?? inheritedBorn ?? -1;
        activeBirths.set(key, born);
        const part = geometry.clone().translate(...position);
        part.setAttribute("detailBorn", new Float32BufferAttribute(
          new Float32Array(part.getAttribute("position").count).fill(born), 1));
        if (family !== undefined) {
          // Theme switching only changes the palette uniforms, never this index.
          part.setAttribute("roofFamily", new Float32BufferAttribute(
            new Float32Array(part.getAttribute("position").count).fill(family), 1));
        }
        return part;
      };
      cpuMs += performance.now() - selectionStarted;
      const disposeBatches = () => [...bodies.flat(), ...trims, ...facades].forEach(geometry => geometry.dispose());
      this.disposePending = disposeBatches;

      const batch = () => {
        this.generationFrame = undefined;
        if (!this.context || version !== this.generation) { disposeBatches(); return; }
        // At most ~3 ms per frame, moving or not.
        const batchStarted = performance.now();
        while (index < candidates.length && performance.now() - batchStarted < 3) {
          const building = candidates[index++];
          try {
            let cached = this.cache.get(building.key);
            if (!cached) {
              const buildingOrigin = originAt(building.center);
              const walls = building.rings.map(part => {
                const rings = ringsForShape(part);
                return facadeGeometry(rings.map(ring =>
                  ring.map(point => localPosition(buildingOrigin, [point[0], point[1]]))),
                  building.base, building.height, building.seed, tileCutEdges(rings, building.tile));
              });
              const facade = mergeGeometries(walls, false);
              walls.forEach(wall => wall.dispose());
              if (!facade || !validGeometry(facade)) { facade?.dispose(); fallback++; continue; }
              cached = { facade };
              this.cache.set(building.key, cached);
            } else {
              cacheHits++;
              this.cache.delete(building.key);
              this.cache.set(building.key, cached);
            }
            // Crowns are optional. Never discard/rebuild a good facade when a
            // crown is newly selected or fails; cache failures to avoid retries
            // on every pan. Every tower keeps its windows and native roof cap.
            if (crownKeys.has(building.key) && !cached.crownAttempted) {
              cached.crownAttempted = true;
              const parts: BufferGeometry[] = [];
              let body: BufferGeometry | null = null;
              let trim: BufferGeometry | undefined;
              try {
                const buildingOrigin = originAt(building.center);
                const polygon = building.rings[0];
                const center = polygonCenter(polygon, buildingOrigin)!;
                const crownHeight = Math.max(1.2, Math.min(
                  (building.height - building.base) * 0.065,
                  Math.min(building.width, building.depth) * 0.16, 5));
                const tiers = tiersFor(building);
                for (const tier of tiers) {
                  const geometry = extrudedTier(polygon, buildingOrigin, center, tier, crownHeight, building.height + 0.20);
                  if (geometry) parts.push(geometry);
                }
                body = mergeGeometries(parts, false);
                const shoulder = tiers[0];
                trim = extrudedTier(polygon, buildingOrigin, center,
                  { from: 0, to: 1, scale: shoulder.scale + 0.006, offsetX: 0, offsetZ: 0 },
                  0.14, building.height + 0.20 + crownHeight * shoulder.to - 0.07, 0.22);
                if (body && trim && validGeometry(body) && validGeometry(trim)) {
                  cached.body = body; cached.trim = trim;
                }
              } catch (error) {
                console.warn("[RunUB crown unavailable; facade preserved]", error);
              } finally {
                parts.forEach(geometry => geometry.dispose());
                if (body !== cached.body) body?.dispose();
                if (trim !== cached.trim) trim?.dispose();
              }
            }
            if (crownKeys.has(building.key) && !cached.body) crownFallback++;
            const position = localPosition(origin, building.center);
            // Only a small selection of landmarks/high-rises receives roof meshes.
            if (cached.body && cached.trim && crownKeys.has(building.key)) {
              const crownBorn = inherited("c:", building);
              bodies[0].push(detailPart(cached.body, `c:${building.key}`, position, building.paletteIndex, crownBorn));
              trims.push(detailPart(cached.trim, `c:${building.key}`, position, building.paletteIndex, crownBorn));
              crowns++;
              renderedCrowns.add(building.key);
            }
            facades.push(detailPart(cached.facade, `f:${building.key}`, position, undefined, inherited("f:", building)));
            renderedBuildings.set(building.key, building);
            detailed++;
            tiers[building.tier]++;
          } catch (error) {
            fallback++;
            console.warn("[RunUB facade unavailable; native tint and cap preserved]", error);
          }
        }
        const duration = performance.now() - batchStarted;
        cpuMs += duration;
        maxBatchMs = Math.max(maxBatchMs, duration);
        if (index < candidates.length) {
          this.generationFrame = requestAnimationFrame(batch);
          return;
        }
        while (this.cache.size > 1024) {
          const oldest = this.cache.keys().next().value!;
          const cached = this.cache.get(oldest)!;
          cached.body?.dispose(); cached.trim?.dispose(); cached.facade.dispose(); this.cache.delete(oldest);
        }
        const nextRoot = new Group();
        const mergeStarted = performance.now();
        const addMesh = (parts: BufferGeometry[], material: Material) => {
          if (!parts.length) return;
          const merged = mergeGeometries(parts, false);
          if (merged) {
            merged.computeBoundingBox();
            merged.computeBoundingSphere();
            const mesh = new Mesh(merged, material);
            // MapLibre owns projection/near clipping. The bounded merged batch
            // must not be rejected using Three's separate frustum assumptions.
            mesh.frustumCulled = false;
            mesh.renderOrder = material === this.facade ? 1 : 0;
            nextRoot.add(mesh);
          }
        };
        try {
          bodies.forEach((parts, i) => addMesh(parts, this.materials[i]));
          addMesh(trims, this.trim);
          addMesh(facades, this.facade);
        } catch (error) {
          this.clearScene(nextRoot);
          this.updating = false;
          if (this.pending || this.dirty) this.queueUpdate();
          console.warn("[RunUB roof accent batch skipped]", error);
          return;
        } finally { disposeBatches(); this.disposePending = undefined; }
        cpuMs += performance.now() - mergeStarted;
        this.pendingRoot = nextRoot;
        // Keep the previous accents visible until the next set is ready. Base geometry
        // never changes, even if compilation fails or the WebGL context is interrupted.
        // Materials and shader variants are shared by every batch and every theme.
        // Compile once per context, rather than holding every cached pan for warm-up.
        const ready = this.shadersReady || !nextRoot.children.length
          ? Promise.resolve() : context.core.warmUp(nextRoot, context.scene);
        void ready.then(() => {
          if (!this.context || version !== this.generation) { this.clearScene(nextRoot); return; }
          if (nextRoot.children.length) this.shadersReady = true;
          const current = viewStateOf(context.map);
          const cameraChanged = context.map.isMoving() || current.zoom !== view.zoom
            || current.bearing !== view.bearing || current.pitch !== view.pitch
            || current.center[0] !== view.center[0] || current.center[1] !== view.center[1];
          // A grow-only batch is world-anchored and removes nothing, so it may be
          // shown while the camera is still moving; the next motion update follows.
          if (cameraChanged && growOnly && context.map.isMoving()) {
            this.dirty = true;
          } else if (cameraChanged) {
            // Preparation/compilation is asynchronous. Never flash a batch for
            // an old zoom into the scene after the user has changed the camera.
            this.clearScene(nextRoot);
            this.pendingRoot = undefined;
            this.dirty = true;
            return;
          }
          this.clearScene(this.root);
          this.root = nextRoot;
          this.pendingRoot = undefined;
          this.anchor = [...view.center];
          context.scene.add(nextRoot);
          this.place(originAt(context.map.getCenter().toArray()));
          this.signature = signature;
          this.selected = renderedBuildings;
          this.selectedCrowns = renderedCrowns;
          // Start new arrivals after compilation; existing details retain their age.
          const now = performance.now();
          const hasArrivals = [...activeBirths.values()].some(born => born < 0);
          if (hasArrivals) {
            for (const [key, born] of activeBirths) if (born < 0) activeBirths.set(key, now);
            for (const child of nextRoot.children) {
              const attribute = (child as Mesh).geometry.getAttribute("detailBorn");
              for (let i = 0; i < attribute.count; i++) {
                if (attribute.getX(i) < 0) attribute.setX(i, now);
              }
              attribute.needsUpdate = true;
            }
          }
          // Briefly leaving the viewport must not restart an existing wall's
          // arrival fade. Keep a bounded LRU of ages, like the geometry cache.
          for (const [key, born] of activeBirths) {
            this.births.delete(key);
            this.births.set(key, born);
          }
          while (this.births.size > 4096) this.births.delete(this.births.keys().next().value!);
          this.fadeUntil = hasArrivals ? now + BUILDING_LOD.arrivalMs : 0;
          this.stats = {
            buildings: features.length, detailed, crowns, tiers, fallback, crownFallback,
            facadeWalls: nextRoot.children.filter(child => (child as Mesh).material === this.facade)
              .reduce((sum, child) => sum + (child as Mesh).geometry.getAttribute("position").count / 6, 0),
            drawCalls: nextRoot.children.length,
            triangles: nextRoot.children.reduce((sum, child) => {
              const geometry = (child as Mesh).geometry;
              return sum + (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
            }, 0), cpuMs: Math.round(cpuMs * 100) / 100,
            queryMs: Math.round(queryMs * 100) / 100,
            maxBatchMs: Math.round(maxBatchMs * 100) / 100,
            readyMs: Math.round(performance.now() - started), cacheHits,
            updates: this.stats.updates + 1,
          };
          if (import.meta.env.DEV) console.info("[RunUB roof accents]", this.stats);
          context.requestRepaint();
        }).catch(error => {
          this.clearScene(nextRoot);
          this.pendingRoot = undefined;
          console.warn("[RunUB roof accents unavailable; base buildings preserved]", error);
        }).finally(() => {
          this.updating = false;
          if (this.context && (this.pending || this.dirty)) this.queueUpdate();
        });
        // warmUp queues compilation for the next custom-layer render; explicitly wake
        // it even when the map and trees are idle.
        context.requestRepaint();
      };
      batch();
    };
    discover();
  }

  place(origin: Origin): void {
    this.root.position.set(...localPosition(origin, this.anchor));
    if (this.context) {
      const weights = buildingDetailWeights(this.context.map.getZoom());
      this.roofWeight.value = this.diagnosticDetails.roofs ? weights.roof : 0;
      this.facade.uniforms.uRoof.value = this.diagnosticDetails.roofs ? weights.roof : 0;
      this.facade.uniforms.uWindows.value = this.diagnosticDetails.windows ? weights.windows : 0;
      this.facade.uniforms.uDensity.value = weights.density;
      this.clock.value = performance.now();
      this.facade.uniforms.uTime.value = this.clock.value;
    }
  }

  frame(): boolean { return performance.now() < this.fadeUntil; }

  setPalette(palette: BuildingPalette): void {
    const theme = ENVIRONMENT_THEMES[`${palette.visualMode}-${palette.phase}`];
    setFacadePalette(this.facade, `${palette.visualMode}-${palette.phase}`);
    this.fillLight.color.set(theme.lighting.fillSky);
    this.fillLight.groundColor.set(theme.lighting.fillGround);
    this.fillLight.intensity = theme.lighting.fillIntensity;
    theme.families.forEach((family, i) => {
      this.roofColors.value[i].set(family.roof);
      this.accentColors.value[i].set(family.accent);
    });
    this.roofEmission.value = theme.lighting.roofEmission;
    this.trimEmission.value = theme.lighting.trimEmission;
    this.context?.requestRepaint();
  }

  refresh(): void { this.dirty = true; this.queueUpdate(); }
  setDiagnosticDetails(details: { windows: boolean; roofs: boolean }): void {
    this.diagnosticDetails = details;
    this.facade.visible = details.windows || details.roofs;
    this.materials.forEach(material => { material.visible = details.roofs; });
    this.trim.visible = details.roofs;
    this.context?.requestRepaint();
  }
  getSelection() {
    return [...this.selected.values()].map(building => ({
      key: building.key, center: building.center, height: building.height,
      crown: this.selectedCrowns.has(building.key),
      tier: building.tier,
      family: building.paletteIndex,
    }));
  }
  getStats() {
    return { ...this.stats, updating: this.updating, cached: this.cache.size,
      dirty: this.dirty, awaitingRender: this.awaitingRender, queued: this.timer !== undefined,
      weights: buildingDetailWeights(this.context?.map.getZoom() ?? 0),
      selectionHash: stableHash(this.signature),
      culledMeshes: this.root.children.filter(child => child.frustumCulled).length,
      lod: (this.context?.map.getZoom() ?? 0) <= BUILDING_LOD.roofStart ? "base"
        : (this.context?.map.getZoom() ?? 0) < BUILDING_LOD.detailFull ? "fading" : "full",
      settled: !this.updating && !this.dirty && !this.awaitingRender && this.timer === undefined
        && performance.now() >= this.fadeUntil };
  }

  private clearScene(root: Group): void {
    for (const child of [...root.children]) {
      if (child instanceof Mesh) child.geometry.dispose();
      root.remove(child);
    }
    root.removeFromParent();
  }

  onRemove(): void {
    this.generation++;
    clearTimeout(this.timer);
    if (this.generationFrame !== undefined) cancelAnimationFrame(this.generationFrame);
    this.disposePending?.();
    this.disposePending = undefined;
    if (this.pendingRoot) this.clearScene(this.pendingRoot);
    this.pendingRoot = undefined;
    this.context?.map.off("sourcedata", this.sourceData);
    this.context?.map.off("render", this.rendered);
    this.context?.map.off("resize", this.resized);
    this.context?.map.getCanvas().removeEventListener("webglcontextrestored", this.restored);
    this.clearScene(this.root);
    this.fillLight.removeFromParent();
    this.fillLight.dispose();
    this.cache.forEach(cached => { cached.body?.dispose(); cached.trim?.dispose(); cached.facade.dispose(); });
    this.cache.clear(); this.footprints.clear(); this.selected.clear(); this.births.clear();
    this.materials.forEach(material => material.dispose());
    this.trim.dispose();
    this.facade.dispose();
    this.context = undefined;
  }
}

export class BuildingArchitectureLayer extends ModuleLayer {
  private readonly architecture: BuildingArchitectureModule;

  constructor(palette: BuildingPalette) {
    const architecture = new BuildingArchitectureModule(palette);
    super("runub-architecture", architecture, { debounceMs: 16, minZoom: BUILDING_LOD.prepareZoom });
    this.architecture = architecture;
  }

  setPalette(palette: BuildingPalette): void { this.architecture.setPalette(palette); }
  refresh(): void { this.architecture.refresh(); }
  getStats() { return this.architecture.getStats(); }
  getSelection() { return this.architecture.getSelection(); }
  setDiagnosticDetails(details: { windows: boolean; roofs: boolean }) { this.architecture.setDiagnosticDetails(details); }
}
