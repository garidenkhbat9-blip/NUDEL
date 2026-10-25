import type { MapGeoJSONFeature } from "maplibre-gl";
import {
  BoxGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type BufferGeometry,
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
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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

const DAY_ROOFS = [
  "#ead8bd",
  "#cbded9",
  "#b5d8c2",
  "#c8c4e8",
  "#b9dce2",
  "#e7c7b7",
  "#e7d1a8",
];
const NIGHT_ROOFS = [
  "#52677b",
  "#455a72",
  "#355b51",
  "#495a89",
  "#356171",
  "#524866",
  "#665344",
];
const NEON_ROOFS = [
  "#64cfc7",
  "#58bed0",
  "#54bb8a",
  "#7a80e8",
  "#49badb",
  "#d77ac7",
  "#df9e62",
];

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

function paletteFor(palette: BuildingPalette): string[] {
  if (palette.visualMode === "neon") return NEON_ROOFS;
  if (palette.phase === "night") return NIGHT_ROOFS;
  return DAY_ROOFS;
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
  if (feature.id === undefined) return 8;
  const type = String(properties.building ?? properties.class ?? "").toLowerCase();
  if (/apartments|commercial|office|civic|public/.test(type)) {
    return 12 + (hash % 12);
  }
  if (area > 600) return 8 + (hash % 10);
  return 4 + (hash % 5);
}

function polygonShape(
  polygon: number[][][],
  origin: Origin
): Shape | undefined {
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
  if (width < 2 || depth < 2 || width > 400 || depth > 400) return undefined;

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
    height: Math.max(height, base + 3),
    base,
    archetype: classifyArchetype(feature, height, area, compactness, hash),
  };
}

class BuildingArchitectureModule implements LayerModule {
  private context?: ModuleContext;
  private root = new Group();
  private anchor: [number, number] = [0, 0];
  private stats = { buildings: 0, detailed: 0, windows: 0 };
  private stateFeatures = new Map<
    string,
    { source: string; sourceLayer: string; id: string | number; height: number }
  >();
  private readonly roofMaterials = new Map<BuildingArchetype, MeshStandardMaterial>();
  private readonly detailMaterials = new Map<BuildingArchetype, MeshStandardMaterial>();
  private windowMaterial: MeshStandardMaterial;
  private readonly instanceGeometries = new Map<BuildingArchetype, BufferGeometry>();
  private readonly windowGeometry = new PlaneGeometry(1.1, 1.5);
  private initialIdleHandler?: () => void;

  constructor(palette: BuildingPalette) {
    this.windowMaterial = new MeshStandardMaterial({
      color: "#d3eff1",
      emissive: "#7da9a5",
      emissiveIntensity: 0.1,
      side: DoubleSide,
      roughness: 0.35,
    });

    for (const archetype of ARCHETYPES) {
      this.roofMaterials.set(archetype, new MeshStandardMaterial({
        color: "#ead8bd",
        roughness: 0.82,
        metalness: 0.05,
        side: DoubleSide,
      }));
      this.detailMaterials.set(archetype, new MeshStandardMaterial({
        color: "#e9e2d2",
        roughness: 0.48,
        metalness: 0.18,
      }));
    }

    this.instanceGeometries.set("future-home", new ConeGeometry(0.7, 1.1, 4));
    this.instanceGeometries.set("neo-apartment", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("sky-garden", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("crystal", new ConeGeometry(0.72, 1.8, 6));
    this.instanceGeometries.set(
      "orbit",
      new SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    );
    this.instanceGeometries.set("commercial", new BoxGeometry(1, 1, 1));
    this.instanceGeometries.set("civic", new SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    this.applyPalette(palette);
  }

  onAdd(context: ModuleContext): void {
    this.context = context;
    context.scene.add(this.root);
    const onInitialIdle = () => {
      const map = this.context?.map;
      if (!map) return;
      map.off("idle", onInitialIdle);
      this.initialIdleHandler = undefined;
      this.update(viewStateOf(map));
    };
    this.initialIdleHandler = onInitialIdle;
    context.map.on("idle", onInitialIdle);
  }

  update(view: ViewState): void {
    if (!this.context) return;
    this.clearScene();
    if (view.zoom < 14.8) {
      this.stats = { buildings: 0, detailed: 0, windows: 0 };
      return;
    }

    const features = this.context.map.queryRenderedFeatures({
      layers: ["runub-building-base", "runub-building-tall"],
    });
    const anchorOrigin = originAt(view.center);
    const unique = new Map<string, MapGeoJSONFeature>();
    for (const feature of features) {
      const key = coordinateKey(feature);
      if (!unique.has(key)) unique.set(key, feature);
    }

    const candidates = [...unique.values()]
      .map((feature) => buildFootprint(feature, anchorOrigin))
      .filter((building): building is BuildingFootprint => building !== undefined)
      .sort((a, b) => {
        const distanceA = Math.hypot(...localPosition(anchorOrigin, a.center));
        const distanceB = Math.hypot(...localPosition(anchorOrigin, b.center));
        return distanceA - distanceB;
      })
      .slice(0, window.innerWidth < 700 ? 450 : 1400);

    this.anchor = view.center;
    const roofsByArchetype = new Map<BuildingArchetype, BufferGeometry[]>();
    const detailsByArchetype = new Map<BuildingArchetype, Matrix4[]>();
    const windowMatrices: Matrix4[] = [];
    const dummy = new Object3D();
    const buildOrigin = originAt(this.anchor);
    const nextStateFeatures = new Map<
      string,
      { source: string; sourceLayer: string; id: string | number; height: number }
    >();
    let detailedCount = 0;

    for (const building of candidates) {
      const feature = unique.get(building.key);
      if (feature && typeof feature.id !== "undefined" && feature.source && feature.sourceLayer) {
        const stateKey = `${feature.source}:${feature.sourceLayer}:${feature.id}`;
        nextStateFeatures.set(stateKey, {
          source: feature.source,
          sourceLayer: feature.sourceLayer,
          id: feature.id,
          height: building.height,
        });
        const previous = this.stateFeatures.get(stateKey);
        if (previous?.height !== building.height) {
          this.context.map.setFeatureState(
            { source: feature.source, sourceLayer: feature.sourceLayer, id: feature.id },
            { runubHeight: building.height }
          );
        }
      }
      const scale = view.zoom < 14 ? 0
        : view.zoom < 15 ? 0.35 + (view.zoom - 14) * 0.35
          : view.zoom < 16 ? 0.7 + (view.zoom - 15) * 0.3
            : 1;
      const visibleHeight = building.height * scale;
      const visibleBase = building.base * scale;
      const center = localPosition(buildOrigin, building.center);
      const compact = building.compactness >= 0.58
        && Math.min(building.width, building.depth) >= 5;

      for (const polygon of building.rings) {
        const shape = polygonShape(polygon, buildOrigin);
        if (!shape) continue;
        const roof = new ShapeGeometry(shape);
        roof.rotateX(-Math.PI / 2);
        roof.translate(0, visibleHeight + 0.08, 0);
        const list = roofsByArchetype.get(building.archetype) ?? [];
        list.push(roof);
        roofsByArchetype.set(building.archetype, list);
      }

      for (const [key, feature] of this.stateFeatures) {
        if (!nextStateFeatures.has(key)) {
          this.context.map.removeFeatureState(feature, "runubHeight");
        }
      }
      this.stateFeatures = nextStateFeatures;

      if (!compact || !pointInRing(building.center, ringsForShape(building.rings[0])[0])) continue;
      detailedCount++;
      const minDimension = Math.min(building.width, building.depth);
      const detailList = detailsByArchetype.get(building.archetype) ?? [];

      const addInstance = (
        scale: [number, number, number],
        y: number,
        geometryRotation = building.rotation
      ) => {
        dummy.position.set(center[0], y, center[2]);
        dummy.rotation.set(0, geometryRotation, 0);
        dummy.scale.set(...scale);
        dummy.updateMatrix();
        detailList.push(dummy.matrix.clone());
      };

      if (building.archetype === "future-home") {
        const capHeight = Math.max(1.4, Math.min(minDimension * 0.3, 4));
        addInstance(
          [minDimension * 0.38, capHeight, minDimension * 0.38],
          visibleHeight + capHeight * 0.5
        );
      } else if (building.archetype === "neo-apartment") {
        addInstance(
          [building.width * 0.88, 0.28, building.depth * 0.88],
          visibleHeight + 0.14
        );
        addInstance(
          [building.width * 0.56, 1.8, building.depth * 0.56],
          visibleHeight + 0.9
        );
      } else if (building.archetype === "sky-garden") {
        addInstance(
          [building.width * 0.72, 1.2, building.depth * 0.72],
          visibleHeight + 0.6
        );
        addInstance(
          [building.width * 0.48, 1.4, building.depth * 0.48],
          visibleHeight + 1.9
        );
      } else if (building.archetype === "crystal") {
        const capHeight = Math.max(3, Math.min(building.height * 0.13, 10));
        addInstance(
          [minDimension * 0.27, capHeight, minDimension * 0.27],
          visibleHeight + capHeight * 0.5,
          building.rotation + Math.PI / 4
        );
      } else if (building.archetype === "orbit") {
        const radius = minDimension * 0.35;
        addInstance([radius * 2, radius * 0.9, radius * 2], visibleHeight + 0.05);
      } else if (building.archetype === "commercial") {
        addInstance(
          [building.width * 0.82, 0.45, building.depth * 0.82],
          visibleHeight + 0.35
        );
      } else {
        const radius = minDimension * 0.24;
        addInstance([radius * 2, radius * 0.9, radius * 2], visibleHeight + 0.05);
      }
      detailsByArchetype.set(building.archetype, detailList);

      const windowLimit = window.innerWidth < 700 ? 3_500 : 12_000;
      if (view.zoom >= 16 && windowMatrices.length < windowLimit && visibleHeight - visibleBase > 10) {
        const rows = Math.min(3, Math.max(1, Math.floor((visibleHeight - visibleBase) / 7)));
        for (const polygon of building.rings) {
          const outerRing = ringsForShape(polygon)[0];
          if (!outerRing || outerRing.length < 3) continue;
          const localRing = outerRing.map((point) =>
            localPosition(buildOrigin, [point[0], point[1]])
          );
          for (let edgeIndex = 0; edgeIndex < localRing.length; edgeIndex++) {
            const start = localRing[edgeIndex];
            const end = localRing[(edgeIndex + 1) % localRing.length];
            const edgeX = end[0] - start[0];
            const edgeZ = end[2] - start[2];
            const edgeLength = Math.hypot(edgeX, edgeZ);
            if (edgeLength < 6) continue;

            const columns = Math.min(4, Math.max(1, Math.floor(edgeLength / 5)));
            const midpointX = (start[0] + end[0]) * 0.5;
            const midpointZ = (start[2] + end[2]) * 0.5;
            const outwardX = midpointX - center[0];
            const outwardZ = midpointZ - center[2];
            const outwardLength = Math.hypot(outwardX, outwardZ);
            if (outwardLength === 0) continue;

            const faceAngle = Math.atan2(outwardX, outwardZ);
            for (let row = 1; row <= rows; row++) {
              const y = visibleBase + (visibleHeight - visibleBase) * row / (rows + 1);
              for (let column = 0; column < columns; column++) {
                const along = (column + 1) / (columns + 1);
                dummy.position.set(
                  start[0] + edgeX * along + (outwardX / outwardLength) * 0.3,
                  y,
                  start[2] + edgeZ * along + (outwardZ / outwardLength) * 0.3
                );
                dummy.rotation.set(0, faceAngle, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                windowMatrices.push(dummy.matrix.clone());
              }
            }
          }
        }
      }
    }

    for (const [archetype, geometries] of roofsByArchetype) {
      const merged = geometries.length === 1
        ? geometries[0]
        : mergeGeometries(geometries, false);
      for (const geometry of geometries) {
        if (geometry !== merged) geometry.dispose();
      }
      if (!merged) continue;
      const mesh = new Mesh(merged, this.roofMaterials.get(archetype));
      mesh.frustumCulled = true;
      this.root.add(mesh);
    }

    for (const [archetype, matrices] of detailsByArchetype) {
      const geometry = this.instanceGeometries.get(archetype);
      const material = this.detailMaterials.get(archetype);
      if (!geometry || !material || matrices.length === 0) continue;
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = true;
      this.root.add(mesh);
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
      this.root.add(windows);
    }

    this.stats = {
      buildings: candidates.length,
      detailed: detailedCount,
      windows: windowMatrices.length,
    };
    this.context.requestRepaint();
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
    if (this.context && this.initialIdleHandler) {
      this.context.map.off("idle", this.initialIdleHandler);
      this.initialIdleHandler = undefined;
    }
    this.clearFeatureHeights();
    this.clearScene();
    this.root.removeFromParent();
    for (const geometry of this.instanceGeometries.values()) geometry.dispose();
    this.windowGeometry.dispose();
    for (const material of this.roofMaterials.values()) material.dispose();
    for (const material of this.detailMaterials.values()) material.dispose();
    this.windowMaterial.dispose();
    this.context = undefined;
  }

  private applyPalette(palette: BuildingPalette): void {
    const colors = paletteFor(palette);
    ARCHETYPES.forEach((archetype, index) => {
      this.roofMaterials.get(archetype)?.color.set(colors[index]);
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
      palette.visualMode === "neon" ? "#72edff" : palette.phase === "night" ? "#ffd28a" : "#356f83"
    );
    this.windowMaterial.emissive.set(
      palette.visualMode === "neon" ? "#51dfff" : palette.phase === "night" ? "#ffae52" : "#75c9dd"
    );
    this.windowMaterial.emissiveIntensity =
      palette.visualMode === "neon" ? 1.6 : palette.phase === "night" ? 0.85 : 0.2;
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
      debounceMs: 180,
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
