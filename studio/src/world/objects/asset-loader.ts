import {
  AmbientLight, Box3, DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, PMREMGenerator,
  Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Object3D, type Texture,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

/** A parsed model, re-centred so its base sits on the ground at the origin. */
export interface PreparedModel {
  template: Group;
  triangles: number;
  size: [number, number, number];
  animations: number;
}

let loader: GLTFLoader | undefined;
function gltfLoader(): GLTFLoader {
  if (loader) return loader;
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: "wasm" });
  loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export async function sha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Plain-language reason a model could not be read. */
export function explainLoadError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/KHR_texture_basisu|ktx2/i.test(text)) return "KTX2 texture-тэй загварыг одоогоор уншиж чадахгүй. PNG/JPEG texture-тэй экспортлоно уу.";
  if (/Failed to load buffer|external|\.bin/i.test(text)) {
    return "Энэ .gltf тусдаа .bin/texture файлтай байна. Бүгдийг нэг файл болгож GLB (.glb) хэлбэрээр экспортлоно уу.";
  }
  return "Загварыг уншиж чадсангүй. Файл эвдэрсэн байж магадгүй — GLB (.glb) хэлбэрээр дахин экспортлоод оруулна уу.";
}

export async function parseModel(file: Blob): Promise<PreparedModel> {
  const buffer = await file.arrayBuffer();
  const gltf: GLTF = await gltfLoader().parseAsync(buffer, "");
  return prepare(gltf);
}

function prepare(gltf: GLTF): PreparedModel {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  let triangles = 0;
  scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const index = mesh.geometry.index;
    triangles += (index ? index.count : mesh.geometry.getAttribute("position")?.count ?? 0) / 3;
    mesh.frustumCulled = false; // the map's camera matrices are custom; culling hides models at the edges
  });
  const box = new Box3().setFromObject(scene);
  const size = box.isEmpty() ? new Vector3(1, 1, 1) : box.getSize(new Vector3());
  const center = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3());
  // Pivot: bottom centre of the bounding box, so altitude 0 = standing on the ground.
  const template = new Group();
  scene.position.set(-center.x, -(box.isEmpty() ? 0 : box.min.y), -center.z);
  template.add(scene);
  return {
    template,
    triangles: Math.round(triangles),
    size: [round(size.x), round(size.y), round(size.z)],
    animations: gltf.animations.length,
  };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** A fresh, independent copy for one placement (skinned meshes keep their own skeleton). */
export function instantiate(model: PreparedModel): Object3D {
  return cloneSkinned(model.template);
}

let thumbRenderer: WebGLRenderer | undefined;
let thumbEnvironment: Texture | undefined;

/** Renders a 256 px transparent preview of a parsed model; undefined when WebGL is unavailable. */
export function renderThumbnail(model: PreparedModel): string | undefined {
  return renderObjectThumbnail(instantiate(model), model.size);
}

/** Renders any object whose base sits at the origin, framed by its size in metres. */
export function renderObjectThumbnail(object: Object3D, [w, h, d]: [number, number, number]): string | undefined {
  try {
    thumbRenderer ??= new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setSize(256, 256, false);
    thumbRenderer.outputColorSpace = SRGBColorSpace;
    if (!thumbEnvironment) {
      const pmrem = new PMREMGenerator(thumbRenderer);
      thumbEnvironment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
    const scene = new Scene();
    scene.environment = thumbEnvironment;
    scene.add(new HemisphereLight(0xdfe9ff, 0x1a2233, 1.6), new AmbientLight(0xffffff, 0.35));
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 5, 4);
    scene.add(sun, object);
    const radius = Math.max(0.01, Math.hypot(w, h, d) / 2);
    const camera = new PerspectiveCamera(30, 1, radius / 100, radius * 100);
    const target = new Vector3(0, h / 2, 0);
    const distance = radius / Math.sin((30 / 2) * (Math.PI / 180)) * 1.05;
    camera.position.copy(target).add(new Vector3(1, 0.7, 1.15).normalize().multiplyScalar(distance));
    camera.lookAt(target);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbRenderer.render(scene, camera);
    scene.remove(object);
    return thumbRenderer.domElement.toDataURL("image/png");
  } catch (error) {
    console.warn("[Studio] thumbnail unavailable", error);
    return undefined;
  }
}

/** Parsed models by asset id; each file is parsed once per session. */
export class ModelCache {
  private models = new Map<string, Promise<PreparedModel>>();
  private readonly loadFile: (id: string) => Promise<Blob | undefined>;
  constructor(loadFile: (id: string) => Promise<Blob | undefined>) { this.loadFile = loadFile; }

  get(id: string): Promise<PreparedModel> {
    let model = this.models.get(id);
    if (!model) {
      model = this.loadFile(id).then((file) => {
        if (!file) throw new Error(`Asset ${id} file is missing`);
        return parseModel(file);
      });
      model.catch(() => this.models.delete(id));
      this.models.set(id, model);
    }
    return model;
  }

  set(id: string, model: PreparedModel): void { this.models.set(id, Promise.resolve(model)); }
  forget(id: string): void { this.models.delete(id); }
}
