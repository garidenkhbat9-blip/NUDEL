import { normalizeObject, type AssetMeta, type PlacedObject } from "./objects/model";
import type { HiddenBuilding } from "./objects/editor-state";
import { isModuleAsset } from "./modules/registry";
import type { Polygon } from "./building-pick";

/**
 * The world the NUDEL map shows: what the Studio publishes into NUDEL/map/public/world/ and the map
 * reads from /world/world.json. Placed objects as the Studio stores them, the map buildings they
 * replace (cut out of the map tiles), and the 3D model files the objects use.
 */
export const PUBLISHED_FORMAT = 1;
/** Folder under the map's public/ the world is written to, and URL path it is served at. */
export const PUBLISHED_DIR = "world";
/** Cloudflare Pages refuses files above 25 MiB. */
export const MAX_PUBLISHED_FILE = 25 * 1024 * 1024;

export interface PublishedAsset { file: string; name: string; bytes: number }
export interface PublishedHidden { id?: number; footprint?: Polygon; parts?: Polygon[] }

export interface PublishedWorld {
  format: typeof PUBLISHED_FORMAT;
  publishedAt: string;
  objects: PlacedObject[];
  hidden: PublishedHidden[];
  /** Model files by asset id, relative to the world folder. */
  assets: Record<string, PublishedAsset>;
}

/** The file name a model is published as: its id (safe characters only) and its own extension. */
export function assetFileName(meta: Pick<AssetMeta, "id" | "fileName">): string {
  const ext = /\.gltf$/i.test(meta.fileName) ? "gltf" : "glb";
  return `assets/${meta.id.replace(/[^a-zA-Z0-9_-]/g, "")}.${ext}`;
}

/** What to publish from the draft: objects switched off in the editor stay out of the city. */
export function createPublishedWorld(
  objects: readonly PlacedObject[],
  hidden: readonly HiddenBuilding[],
  assets: readonly AssetMeta[],
  now: Date = new Date(),
): { world: PublishedWorld; missing: string[] } {
  const shown = objects.filter((o) => o.visible).map((o) => normalizeObject(o));
  const byId = new Map(assets.map((a) => [a.id, a]));
  const used = [...new Set(shown.filter((o) => !isModuleAsset(o.assetId)).map((o) => o.assetId))];
  const missing = used.filter((id) => !byId.has(id));
  const files: Record<string, PublishedAsset> = {};
  for (const id of used) {
    const meta = byId.get(id);
    if (meta) files[id] = { file: assetFileName(meta), name: meta.name, bytes: meta.bytes };
  }
  return {
    world: {
      format: PUBLISHED_FORMAT,
      publishedAt: now.toISOString(),
      objects: shown.filter((o) => isModuleAsset(o.assetId) || files[o.assetId]),
      hidden: hidden.filter((b) => b.footprint || b.parts?.length)
        .map((b) => ({ id: b.id, footprint: b.footprint, parts: b.parts })),
      assets: files,
    },
    missing,
  };
}

const isPolygon = (p: unknown): p is Polygon =>
  Array.isArray(p) && p.every((ring) => Array.isArray(ring) && ring.every((pt) => Array.isArray(pt) && pt.length >= 2 && pt.every(Number.isFinite)));

/** Reads a published world, dropping anything malformed; null when it is not one. */
export function readPublishedWorld(json: unknown): PublishedWorld | null {
  if (!json || typeof json !== "object") return null;
  const w = json as Partial<PublishedWorld>;
  if (w.format !== PUBLISHED_FORMAT || !Array.isArray(w.objects)) return null;
  const assets: Record<string, PublishedAsset> = {};
  for (const [id, a] of Object.entries(w.assets ?? {})) {
    if (a && typeof a.file === "string" && /^assets\/[a-zA-Z0-9_-]+\.(glb|gltf)$/.test(a.file)) assets[id] = a;
  }
  const objects: PlacedObject[] = [];
  for (const o of w.objects) {
    try {
      if (o && typeof o === "object" && typeof o.id === "string" && typeof o.assetId === "string"
        && (isModuleAsset(o.assetId) || assets[o.assetId])) objects.push(normalizeObject(o));
    } catch { /* skip a broken object */ }
  }
  const hidden = (Array.isArray(w.hidden) ? w.hidden : [])
    .filter((b) => b && (isPolygon(b.footprint) || (Array.isArray(b.parts) && b.parts.every(isPolygon))))
    .map((b) => ({ id: Number.isFinite(b.id) ? b.id : undefined, footprint: isPolygon(b.footprint) ? b.footprint : undefined, parts: Array.isArray(b.parts) ? b.parts : undefined }));
  return { format: PUBLISHED_FORMAT, publishedAt: String(w.publishedAt ?? ""), objects, hidden, assets };
}

/** The tile masks for the published hidden buildings (see tile-mask.ts). */
export function masksOf(world: Pick<PublishedWorld, "hidden">): { id?: number; polygon: Polygon }[] {
  return world.hidden.flatMap((b) => (b.parts?.length ? b.parts : b.footprint ? [b.footprint] : []).map((polygon) => ({ id: b.id, polygon })));
}
