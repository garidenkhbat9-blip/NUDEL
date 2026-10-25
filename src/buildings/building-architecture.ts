import type {
  MapGeoJSONFeature,
  MapSourceDataEvent,
} from "maplibre-gl";
import {
  BoxGeometry,
  ConeGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  type BufferGeometry,
  Group,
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

type BuildingArchetype =
  | "future-home"
  | "neo-apartment"
  | "sky-garden"
  | "crystal"
  | "orbit"
  | "commercial"
  | "civic";

type VisualMode = "normal" | "neon";
type Phase = "day" | "night";

export interface BuildingPalette {
  visualMode: VisualMode;
  phase: Phase;
}

interface BuildingFootprint {
  key: string;
  rings: number[][][][];
  center: [number, number];
  width: number;
  depth: number;
  compactness: number;
  rotation: number;
  area: number;
  height: number;
  base: number;
  archetype: BuildingArchetype;
}

const ARCHETYPES: BuildingArchetype[] = [
  "future-home",
  "neo-apartment",
  "sky-garden",
  "crystal",
  "orbit",
  "commercial",
  "civic",
];

interface BuildingTier {
  from: number;
  to: number;
  scale: number;
  offsetX: number;
  offsetZ: number;
}

function tiersFor(building: BuildingFootprint): BuildingTier[] {
  const hash = stableHash(building.key);
  const offset = (hash % 2 === 0 ? 1 : -1)
    * Math.min(Math.min(building.width, building.depth) * 0.025, 0.35);
  const profiles: Record<BuildingArchetype, number[][]> = {
    "future-home": [[0, 0.64, 1], [0.64, 1, 0.68]],
    "neo-apartment": [[0, 0.5, 1], [0.5, 0.8, 0.78], [0.8, 1, 0.56]],
    "sky-garden": [[0, 0.38, 1], [0.38, 0.67, 0.74], [0.67, 0.88, 0.54], [0.88, 1, 0.38]],
    crystal: [[0, 0.16, 0.96], [0.16, 0.72, 0.74], [0.72, 1, 0.48]],
    orbit: [[0, 0.48, 0.96], [0.48, 0.78, 0.82], [0.78, 0.93, 0.9], [0.93, 1, 0.62]],
    commercial: [[0, 0.68, 1], [0.68, 0.88, 0.8], [0.88, 1, 0.6]],
    civic: [[0, 0.32, 1], [0.32, 0.72, 0.76], [0.72, 0.94, 0.54], [0.94, 1, 0.38]],
  };
  const profile = profiles[building.archetype];
  return profile.map(([from, to, scale], index) => ({
    from,
    to,
    scale,
    offsetX: index === 0 ? 0 : offset * (index % 2 === 0 ? -0.5 : 1),
    offsetZ: index === 0 ? 0 : -offset * (index % 2 === 0 ? 1 : 0.5),
  }));
}

function numberProperty(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function coordinateKey(feature: MapGeoJSONFeature): string {
  if (typeof feature.id === "string" || typeof feature.id === "number") {
    return `${feature.sourceLayer ?? "building"}:${feature.id}`;
  }
  if (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon") {
    return `${feature.sourceLayer ?? "building"}:${feature.geometry.type}`;
  }
  const coordinates = JSON.stringify(feature.geometry.coordinates);
  return `${feature.sourceLayer ?? "building"}:${stableHash(coordinates).toString(16)}`;
}

function polygonsOf(feature: MapGeoJSONFeature): number[][][][] {
  const geometry = feature.geometry;
  if (geometry.type === "Polygon") return [geometry.coordinates as number[][][]];
  if (geometry.type === "MultiPolygon") return geometry.coordinates as number[][][][];
  return [];
}

function ringsForShape(polygon: number[][][]): number[][][] {
  return polygon.map((ring) => {
    const openRing = ring.length > 1
      && ring[0][0] === ring[ring.length - 1][0]
      && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring;
    return openRing;
  });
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

function pointInPolygon(point: [number, number], polygon: number[][][]): boolean {
  const rings = ringsForShape(polygon);
  return rings.length > 0
    && pointInRing(point, rings[0])
    && !rings.slice(1).some((ring) => pointInRing(point, ring));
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
  feature: MapGeoJSONFeature,
  height: number,
  area: number,
  compactness: number,
  hash: number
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
  if (compactness > 0.76 && area > 350 && hash % 7 === 0) return "orbit";
  if (height >= 65) return "crystal";
  if (height >= 30) return "sky-garden";
  if (height >= 13) return "neo-apartment";
  if (building === "apartments" || building === "residential") {
    return hash % 3 === 0 ? "neo-apartment" : "future-home";
  }
  return "future-home";
}

function buildingHeight(
  feature: MapGeoJSONFeature,
  area: number,
  hash: number
): number {
  const properties = feature.properties ?? {};
  const supplied = numberProperty(properties.render_height)
    ?? numberProperty(properties.height);
  if (supplied !== undefined && supplied > 0) return Math.min(supplied, 240);

  const floors = numberProperty(properties["building:levels"]);
  if (floors !== undefined && floors > 0) return Math.max(4, Math.min(floors * 3.1, 180));
  const type = String(properties.building ?? properties.class ?? "").toLowerCase();
  if (/apartments|commercial|office|civic|public/.test(type)) {
    return 12 + (hash % 12);
  }
  if (area > 2_500) return 18 + (hash % 16);
  if (area > 1_000) return 12 + (hash % 12);
  if (area > 600) return 8 + (hash % 10);
  if (area > 220) return 7 + (hash % 7);
  return 5 + (hash % 5);
}

function buildFootprint(
  feature: MapGeoJSONFeature,
  anchorOrigin: Origin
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
  if (width < 2 || depth < 2 || width > 140 || depth > 140) return undefined;

  area = Math.abs(area) / 2;
  const compactness = Math.min(area / (width * depth), 1);
  const hash = stableHash(coordinateKey(feature));
  const properties = feature.properties ?? {};
  const height = buildingHeight(feature, area, hash);
  const base = Math.max(0, numberProperty(properties.render_min_height)
    ?? numberProperty(properties.min_height)
    ?? 0);

  return {
    key: coordinateKey(feature),
    rings: polygons,
    center,
    width,
    depth,
    compactness,
    rotation,
    area,
    height: Math.max(height, base + 3),
    base,
    archetype: classifyArchetype(feature, height, area, compactness, hash),
  };
}

class BuildingArchitectureModule implements LayerModule {
  private context?: ModuleContext;
  private root = new Group();
  private anchor: [number, number] = [0, 0];
  private stats = {
    buildings: 0,
    detailed: 0,
    windows: 0,
    threeDrawCalls: 0,
    threeTriangles: 0,
    cacheHits: 0,
    cpuMs: 0,
    maxBatchMs: 0,
    queryMs: 0,
    firstDetailedMs: null as number | null,
  };
  private stateFeatures = new Map<
    string,
    { source: string; sourceLayer: string; id: string | number; height: number }
  >();
  private static footprintCache = new Map<string, BuildingFootprint>();
  private readonly detailMaterials = new Map<BuildingArchetype, MeshStandardMaterial>();
  private readonly trimMaterial = new MeshStandardMaterial({
    color: "#a9c5bf",
    roughness: 0.35,
    metalness: 0.55,
    side: DoubleSide,
  });
  private windowMaterial: MeshStandardMaterial;
  private readonly instanceGeometries = new Map<BuildingArchetype, BufferGeometry>();
  private readonly windowGeometry = new BoxGeometry(0.82, 1.05, 0.08);
  private readonly balconyGeometry = new BoxGeometry(1, 0.16, 0.3);
  private readonly ringGeometry = new RingGeometry(0.82, 1, 24);
  private sourceDataHandler?: (event: MapSourceDataEvent) => void;
  private idleHandler?: () => void;
  private updateFrame?: number;
  private generationFrame?: number;
  private contentSignature = "";
  private updating = false;
  private pendingView?: ViewState;
  private mountedAt = 0;
  private mediumLod = false;
  private nearLod = false;

  constructor(palette: BuildingPalette) {
    this.windowMaterial = new MeshStandardMaterial({
      color: "#6ba8ad",
      emissive: "#78bdba",
      emissiveIntensity: 0.16,
      side: DoubleSide,
      roughness: 0.35,
      metalness: 0.24,
    });

    for (const archetype of ARCHETYPES) {
      this.detailMaterials.set(archetype, new MeshStandardMaterial({
        color: "#e9e2d2",
        roughness: 0.48,
        metalness: 0.18,
      }));
    }

    this.instanceGeometries.set(
      "future-home",
      new SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)
    );
    this.instanceGeometries.set("neo-apartment", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("sky-garden", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("crystal", new ConeGeometry(0.72, 1.8, 6));
    this.instanceGeometries.set(
      "orbit",
      new SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    );
    this.instanceGeometries.set("commercial", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("civic", new SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    this.applyPalette(palette);
  }

  onAdd(context: ModuleContext): void {
    this.context = context;
    this.mountedAt = performance.now();
    context.scene.add(this.root);
    this.sourceDataHandler = (event) => {
      if (event.sourceId === "openmaptiles" && event.sourceDataType === "content") {
        this.queueUpdate();
      }
    };
    context.map.on("sourcedata", this.sourceDataHandler);
    this.idleHandler = () => this.queueUpdate();
    context.map.on("idle", this.idleHandler);
    this.queueUpdate();
  }

  private queueUpdate(): void {
    if (this.updateFrame !== undefined || !this.context) return;
    this.updateFrame = requestAnimationFrame(() => {
      this.updateFrame = requestAnimationFrame(() => {
        this.updateFrame = undefined;
        const map = this.context?.map;
        if (map) this.update(viewStateOf(map));
      });
    });
  }

  update(view: ViewState): void {
    if (!this.context) return;
    if (this.updating) {
      this.pendingView = view;
      return;
    }
    if (view.zoom < 14.8) {
      this.mediumLod = false;
      this.nearLod = false;
      this.clearScene();
      this.clearFeatureHeights();
      this.contentSignature = "";
      this.stats = {
        buildings: 0,
        detailed: 0,
        windows: 0,
        threeDrawCalls: 0,
        threeTriangles: 0,
        cacheHits: 0,
        cpuMs: 0,
        maxBatchMs: 0,
        queryMs: 0,
        firstDetailedMs: this.stats.firstDetailedMs,
      };
      return;
    }

    const queryStarted = performance.now();
    const features = this.context.map.queryRenderedFeatures({
      layers: ["runub-building-shadow"],
    });
    const anchorOrigin = originAt(view.center);
    const unique = new Map<string, MapGeoJSONFeature>();
    for (const feature of features) {
      const key = coordinateKey(feature);
      if (!unique.has(key)) unique.set(key, feature);
    }

    let cacheHits = 0;
    const candidates = [...unique.values()]
      .map((feature) => {
        const key = coordinateKey(feature);
        const cached = BuildingArchitectureModule.footprintCache.get(key);
        if (cached) {
          BuildingArchitectureModule.footprintCache.delete(key);
          BuildingArchitectureModule.footprintCache.set(key, cached);
          cacheHits++;
          return cached;
        }
        const footprint = buildFootprint(feature, anchorOrigin);
        if (footprint) {
          BuildingArchitectureModule.footprintCache.set(key, footprint);
          if (BuildingArchitectureModule.footprintCache.size > 1_500) {
            const oldest = BuildingArchitectureModule.footprintCache.keys().next().value;
            if (oldest !== undefined) BuildingArchitectureModule.footprintCache.delete(oldest);
          }
        }
        return footprint;
      })
      .filter((building): building is BuildingFootprint => building !== undefined)
      .sort((a, b) => {
        const distanceA = Math.hypot(...localPosition(anchorOrigin, a.center));
        const distanceB = Math.hypot(...localPosition(anchorOrigin, b.center));
        return distanceA - distanceB;
      })
      .slice(0, window.innerWidth < 700 ? 450 : 1_800);
    const queryMs = performance.now() - queryStarted;
    if (candidates.length === 0) {
      this.contentSignature = "";
      return;
    }

    if (this.mediumLod ? view.zoom < 14.9 : view.zoom >= 15.2) {
      this.mediumLod = !this.mediumLod;
    }
    if (this.nearLod ? view.zoom < 15.7 : view.zoom >= 16) {
      this.nearLod = !this.nearLod;
    }
    const lod = this.nearLod ? "near" : this.mediumLod ? "medium" : "far";
    const signature = `${lod}:${candidates
      .map((building) => building.key)
      .sort()
      .join("|")}`;
    if (signature === this.contentSignature) return;

    this.updating = true;
    const detailsByArchetype = new Map<BuildingArchetype, Matrix4[]>();
    const windowMatrices: Matrix4[] = [];
    const balconyMatrices: Matrix4[] = [];
    const ringMatrices: Matrix4[] = [];
    const dummy = new Object3D();
    const buildOrigin = originAt(view.center);
    const nextStateFeatures = new Map<
      string,
      { source: string; sourceLayer: string; id: string | number; height: number }
    >();
    let detailedCount = 0;
    let candidateIndex = 0;
    let cpuMs = 0;
    let maxBatchMs = 0;

    const processBatch = () => {
      this.generationFrame = undefined;
      if (!this.context) {
        this.updating = false;
        return;
      }
      const batchStarted = performance.now();
      while (
        candidateIndex < candidates.length
        && performance.now() - batchStarted < 5
      ) {
      const building = candidates[candidateIndex++];
      const feature = unique.get(building.key);
      if (
        feature
        && (typeof feature.id === "string" || typeof feature.id === "number")
        && feature.source
        && feature.sourceLayer
      ) {
        const stateKey = `${feature.source}:${feature.sourceLayer}:${feature.id}`;
        nextStateFeatures.set(stateKey, {
          source: feature.source,
          sourceLayer: feature.sourceLayer,
          id: feature.id,
          height: building.height,
        });
        const previous = this.stateFeatures.get(stateKey);
        if (!previous || previous.height !== building.height) {
          this.context.map.setFeatureState(
            { source: feature.source, sourceLayer: feature.sourceLayer, id: feature.id },
            { runubHeight: building.height }
          );
        }
      }
      const visibleHeight = building.height;
      const visibleBase = building.base;
      const center = localPosition(buildOrigin, building.center);
      const compact = building.compactness >= 0.58
        && Math.min(building.width, building.depth) >= 5;
      const tiers = tiersFor(building);
      const topTier = tiers[tiers.length - 1];
      const topCenter: [number, number, number] = [
        center[0] + topTier.offsetX,
        center[1],
        center[2] + topTier.offsetZ,
      ];

      if (
        !this.mediumLod
        || !compact
        || !pointInPolygon(building.center, building.rings[0])
      ) continue;
      detailedCount++;
      const minDimension = Math.min(building.width, building.depth);
      const detailList = detailsByArchetype.get(building.archetype) ?? [];

      const addInstance = (
        scale: [number, number, number],
        y: number,
        geometryRotation = building.rotation
      ) => {
        dummy.position.set(topCenter[0], y, topCenter[2]);
        dummy.rotation.set(0, geometryRotation, 0);
        dummy.scale.set(...scale);
        dummy.updateMatrix();
        detailList.push(dummy.matrix.clone());
      };

      if (building.archetype === "future-home") {
        const capHeight = Math.max(1.2, Math.min(minDimension * 0.24, 3.2));
        addInstance(
          [minDimension * 0.3, capHeight, minDimension * 0.3],
          visibleBase + visibleHeight + capHeight * 0.5
        );
      } else if (building.archetype === "neo-apartment") {
        addInstance(
          [building.width * topTier.scale, 0.18, building.depth * topTier.scale],
          visibleBase + visibleHeight + 0.09
        );
      } else if (building.archetype === "sky-garden") {
        addInstance(
          [building.width * topTier.scale, 0.22, building.depth * topTier.scale],
          visibleBase + visibleHeight + 0.11
        );
      } else if (building.archetype === "crystal") {
        const capHeight = Math.max(3, Math.min(building.height * 0.13, 10));
        addInstance(
          [minDimension * topTier.scale * 0.3, capHeight, minDimension * topTier.scale * 0.3],
          visibleBase + visibleHeight + capHeight * 0.46,
          building.rotation + Math.PI / 4
        );
      } else if (building.archetype === "orbit") {
        const radius = minDimension * topTier.scale * 0.35;
        dummy.position.set(topCenter[0], visibleBase + visibleHeight + 0.14, topCenter[2]);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(radius, radius, radius);
        dummy.updateMatrix();
        ringMatrices.push(dummy.matrix.clone());
      } else if (building.archetype === "commercial") {
        addInstance(
          [building.width * topTier.scale * 0.8, 0.18, building.depth * topTier.scale * 0.8],
          visibleBase + visibleHeight + 0.08
        );
      } else {
        const radius = minDimension * topTier.scale * 0.27;
        addInstance(
          [radius * 2, Math.max(2, Math.min(building.height * 0.12, 8)), radius * 2],
          visibleBase + visibleHeight
        );
      }
      detailsByArchetype.set(building.archetype, detailList);

      const windowLimit = window.innerWidth < 700 ? 3_500 : 12_000;
      const buildingWindowMatrices: Matrix4[] = [];
      const buildingWindowLimit = Math.min(windowLimit, 2_400);
      let buildingWindowOverflow = false;
      if (this.nearLod && visibleHeight - visibleBase > 10) {
        for (const polygon of building.rings) {
          const outerRing = ringsForShape(polygon)[0];
          if (!outerRing || outerRing.length < 3) continue;
          const polygonCenter = localPosition(
            buildOrigin,
            footprintCenter(outerRing)
          );
          const footprintRing = outerRing.map((point) =>
            localPosition(buildOrigin, [point[0], point[1]])
          );
          const rows = Math.max(
            0,
            Math.floor((visibleHeight - visibleBase - 1.2) / 3.2)
          );
          for (let edgeIndex = 0; edgeIndex < footprintRing.length; edgeIndex++) {
            if (buildingWindowMatrices.length >= buildingWindowLimit) {
              buildingWindowOverflow = true;
              break;
            }
            const start = footprintRing[edgeIndex];
            const end = footprintRing[(edgeIndex + 1) % footprintRing.length];
            const edgeX = end[0] - start[0];
            const edgeZ = end[2] - start[2];
            const edgeLength = Math.hypot(edgeX, edgeZ);
            if (edgeLength < 3.5) continue;

            const columns = Math.min(8, Math.max(1, Math.floor((edgeLength - 1.2) / 2.8)));
            if (rows === 0) continue;
            const midpointX = (start[0] + end[0]) * 0.5;
            const midpointZ = (start[2] + end[2]) * 0.5;
            const outwardX = midpointX - polygonCenter[0];
            const outwardZ = midpointZ - polygonCenter[2];
            const outwardLength = Math.hypot(outwardX, outwardZ);
            if (outwardLength === 0) continue;

            const faceAngle = Math.atan2(outwardX, outwardZ);
            for (let row = 0; row < rows; row++) {
              const y = visibleBase + 1 + row * 3.2;
              if (y + 1.05 > visibleBase + visibleHeight - 0.35) continue;
              if (buildingWindowMatrices.length >= buildingWindowLimit) {
                buildingWindowOverflow = true;
                break;
              }
              for (let column = 0; column < columns; column++) {
                if (buildingWindowMatrices.length >= buildingWindowLimit) {
                  buildingWindowOverflow = true;
                  break;
                }
                const along = (column + 1) / (columns + 1);
                dummy.position.set(
                  start[0] + edgeX * along + (outwardX / outwardLength) * 0.055,
                  y,
                  start[2] + edgeZ * along + (outwardZ / outwardLength) * 0.055
                );
                dummy.rotation.set(0, faceAngle, 0);
                const litVariation = stableHash(
                  `${building.key}:${edgeIndex}:${row}:${column}`
                ) % 5;
                const size = litVariation === 0 ? 0.82 : 1;
                dummy.scale.set(size, size, 1);
                dummy.updateMatrix();
                buildingWindowMatrices.push(dummy.matrix.clone());
              }
            }

            if (building.archetype === "neo-apartment" || building.archetype === "sky-garden") {
              const balconyRows = Math.min(2, Math.floor((visibleHeight - visibleBase) / 12));
              for (let row = 0; row < balconyRows; row++) {
                dummy.position.set(
                  midpointX + (outwardX / outwardLength) * 0.12,
                  visibleBase + (visibleHeight - visibleBase) * (row + 1) / (balconyRows + 1),
                  midpointZ + (outwardZ / outwardLength) * 0.12
                );
                dummy.rotation.set(0, -Math.atan2(edgeZ, edgeX), 0);
                dummy.scale.set(edgeLength * 0.9, 1, 1);
                dummy.updateMatrix();
                balconyMatrices.push(dummy.matrix.clone());
              }
            }
          }
        }
      }
      if (
        !buildingWindowOverflow
        && buildingWindowMatrices.length > 0
        && windowMatrices.length + buildingWindowMatrices.length <= windowLimit
      ) {
        windowMatrices.push(...buildingWindowMatrices);
      }
    }

    const batchMs = performance.now() - batchStarted;
    cpuMs += batchMs;
    maxBatchMs = Math.max(maxBatchMs, batchMs);
    if (candidateIndex < candidates.length) {
      this.generationFrame = requestAnimationFrame(processBatch);
        return;
      }

      const nextRoot = new Group();
    for (const [key, feature] of this.stateFeatures) {
      if (!nextStateFeatures.has(key)) {
        this.context.map.removeFeatureState(feature, "runubHeight");
      }
    }
    this.stateFeatures = nextStateFeatures;

    for (const [archetype, matrices] of detailsByArchetype) {
      const geometry = this.instanceGeometries.get(archetype);
      const material = this.detailMaterials.get(archetype);
      if (!geometry || !material || matrices.length === 0) continue;
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = true;
      nextRoot.add(mesh);
    }

    if (windowMatrices.length > 0) {
      const windows = new InstancedMesh(
        this.windowGeometry,
        this.windowMaterial,
        windowMatrices.length
      );
      windowMatrices.forEach((matrix, index) => windows.setMatrixAt(index, matrix));
      windows.instanceMatrix.needsUpdate = true;
      windows.computeBoundingSphere();
      windows.frustumCulled = true;
      nextRoot.add(windows);
    }
    if (balconyMatrices.length > 0) {
      const balconies = new InstancedMesh(
        this.balconyGeometry,
        this.trimMaterial,
        balconyMatrices.length
      );
      balconyMatrices.forEach((matrix, index) => balconies.setMatrixAt(index, matrix));
      balconies.instanceMatrix.needsUpdate = true;
      balconies.computeBoundingSphere();
      nextRoot.add(balconies);
    }
    if (ringMatrices.length > 0) {
      const rings = new InstancedMesh(this.ringGeometry, this.trimMaterial, ringMatrices.length);
      ringMatrices.forEach((matrix, index) => rings.setMatrixAt(index, matrix));
      rings.instanceMatrix.needsUpdate = true;
      rings.computeBoundingSphere();
      nextRoot.add(rings);
    }

    let threeTriangles = 0;
    for (const object of nextRoot.children) {
      if (!(object instanceof Mesh)) continue;
      const geometry = object.geometry;
      const triangleCount = (
        geometry.index?.count ?? geometry.getAttribute("position").count
      ) / 3;
      threeTriangles += triangleCount * (object instanceof InstancedMesh ? object.count : 1);
    }
    const threeDrawCalls = nextRoot.children.length;

    this.clearScene();
    for (const child of [...nextRoot.children]) {
      nextRoot.remove(child);
      this.root.add(child);
    }
    this.anchor = view.center;
    const firstDetailed = this.stats.firstDetailedMs === null && detailedCount > 0;
    this.stats = {
      buildings: candidates.length,
      detailed: detailedCount,
      windows: windowMatrices.length,
      threeDrawCalls,
      threeTriangles: Math.round(threeTriangles),
      cacheHits,
      cpuMs: Math.round(cpuMs * 100) / 100,
      maxBatchMs: Math.round(maxBatchMs * 100) / 100,
      queryMs: Math.round(queryMs * 100) / 100,
      firstDetailedMs: this.stats.firstDetailedMs
        ?? (detailedCount > 0 ? Math.round(performance.now() - this.mountedAt) : null),
    };
    this.contentSignature = signature;
    this.updating = false;
    this.context.requestRepaint();
    if (import.meta.env.DEV) {
      console.debug("[RunUB building generation]", JSON.stringify(this.stats));
      if (firstDetailed && this.stats.firstDetailedMs !== null) {
        console.info("[RunUB first detailed buildings]", `${this.stats.firstDetailedMs}ms`);
      }
    }
    if (this.pendingView) {
      this.pendingView = undefined;
      this.queueUpdate();
    }
    };

    processBatch();
  }

  place(origin: Origin): void {
    if (this.root.children.length === 0) return;
    const position = localPosition(origin, this.anchor);
    this.root.position.set(position[0], position[1], position[2]);
  }

  setPalette(palette: BuildingPalette): void {
    this.applyPalette(palette);
    this.context?.requestRepaint();
  }

  styleChanged(attached: boolean): void {
    if (!attached) this.stateFeatures.clear();
  }

  getStats(): Readonly<typeof this.stats> {
    return this.stats;
  }

  onRemove(): void {
    if (this.context && this.sourceDataHandler) {
      this.context.map.off("sourcedata", this.sourceDataHandler);
      this.sourceDataHandler = undefined;
    }
    if (this.context && this.idleHandler) {
      this.context.map.off("idle", this.idleHandler);
      this.idleHandler = undefined;
    }
    if (this.updateFrame !== undefined) {
      cancelAnimationFrame(this.updateFrame);
      this.updateFrame = undefined;
    }
    if (this.generationFrame !== undefined) {
      cancelAnimationFrame(this.generationFrame);
      this.generationFrame = undefined;
    }
    this.clearFeatureHeights();
    this.clearScene();
    this.root.removeFromParent();
    for (const geometry of this.instanceGeometries.values()) geometry.dispose();
    this.windowGeometry.dispose();
    this.balconyGeometry.dispose();
    this.ringGeometry.dispose();
    for (const material of this.detailMaterials.values()) material.dispose();
    this.trimMaterial.dispose();
    this.windowMaterial.dispose();
    this.pendingView = undefined;
    this.updating = false;
    this.context = undefined;
  }

  private applyPalette(palette: BuildingPalette): void {
    this.trimMaterial.color.set(
      palette.visualMode === "neon"
        ? palette.phase === "night" ? "#64cfff" : "#4c9cac"
        : palette.phase === "night" ? "#bb906a" : "#8cafa0"
    );
    ARCHETYPES.forEach((archetype, index) => {
      this.detailMaterials.get(archetype)?.color.set(
        archetype === "sky-garden"
          ? palette.visualMode === "neon" ? "#4dd6ae" : palette.phase === "night" ? "#46705b" : "#9bbc8c"
          : archetype === "civic"
            ? palette.visualMode === "neon" ? "#d8a9ff" : palette.phase === "night" ? "#e1b879" : "#e8d8b7"
            : palette.visualMode === "neon"
              ? index % 2 === 0 ? "#54dfff" : "#bf8cff"
              : palette.phase === "night" ? "#e1b879" : "#e8e4d9"
      );
    });
    this.windowMaterial.color.set(
      palette.visualMode === "neon" ? "#72edff" : palette.phase === "night" ? "#ffd28a" : "#548d96"
    );
    this.windowMaterial.emissive.set(
      palette.visualMode === "neon" ? "#51dfff" : palette.phase === "night" ? "#ffae52" : "#75c9dd"
    );
    this.windowMaterial.emissiveIntensity =
      palette.visualMode === "neon" ? 1.6 : palette.phase === "night" ? 0.85 : 0.28;
    this.detailMaterials.forEach((material, archetype) => {
      material.emissive.set(
        palette.visualMode === "neon" && ARCHETYPES.indexOf(archetype) >= 3
          ? "#4d83ff"
          : "#000000"
      );
      material.emissiveIntensity = palette.visualMode === "neon" ? 0.5 : 0;
    });
  }

  private clearScene(): void {
    for (const child of [...this.root.children]) {
      if (child instanceof Mesh || child instanceof InstancedMesh) {
        if (child.geometry !== this.windowGeometry
          && child.geometry !== this.balconyGeometry
          && child.geometry !== this.ringGeometry
          && ![...this.instanceGeometries.values()].includes(child.geometry)) {
          child.geometry.dispose();
        }
      }
      this.root.remove(child);
    }
  }

  private clearFeatureHeights(): void {
    if (!this.context) return;
    for (const feature of this.stateFeatures.values()) {
      this.context.map.removeFeatureState(feature, "runubHeight");
    }
    this.stateFeatures.clear();
  }
}

export class BuildingArchitectureLayer extends ModuleLayer {
  private readonly architecture: BuildingArchitectureModule;

  constructor(palette: BuildingPalette) {
    const architecture = new BuildingArchitectureModule(palette);
    super("runub-architecture", architecture, {
      debounceMs: 40,
      minZoom: 14.8,
    });
    this.architecture = architecture;
  }

  setPalette(palette: BuildingPalette): void {
    this.architecture.setPalette(palette);
  }

  getStats(): Readonly<{ buildings: number; detailed: number; windows: number }> {
    return this.architecture.getStats();
  }
}
