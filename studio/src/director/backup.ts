import type { WorldStorage } from "../world/objects/storage";
import type { WorldDraft } from "../world/objects/editor-state";
import type { AssetMeta } from "../world/objects/model";
import { readContent, type Content } from "./content";

/**
 * One file with everything the Studio keeps in this browser: placed objects, hidden buildings,
 * rules, missions, events and the 3D model files themselves.
 * Layout: magic, header length (uint32, little endian), JSON header, then the models back to back.
 */
const MAGIC = "NUDELBK1";
interface Header { savedAt: string; draft: WorldDraft; content: Content; assets: { meta: AssetMeta; size: number; type: string }[] }
export interface Backup { savedAt: string; draft: WorldDraft; content: Content; assets: { meta: AssetMeta; file: Blob }[] }

export async function createBackup(storage: WorldStorage, content: Content, now: Date): Promise<{ file: Blob; missing: string[] }> {
  const files: Blob[] = [], missing: string[] = [], assets: Header["assets"] = [];
  for (const meta of await storage.listAssets()) {
    const file = await storage.getAssetFile(meta.id);
    if (!file) { missing.push(meta.name); continue; }
    files.push(file); assets.push({ meta, size: file.size, type: file.type });
  }
  const header: Header = { savedAt: now.toISOString(), draft: await storage.loadDraft(), content, assets };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.byteLength, true);
  return { file: new Blob([MAGIC, length.buffer, json, ...files], { type: "application/octet-stream" }), missing };
}

/** Throws a message for the admin when the file is not a whole backup. */
export async function readBackup(file: Blob): Promise<Backup> {
  const broken = new Error("Энэ файл NUDEL Studio-гийн нөөц биш, эсвэл гэмтсэн байна.");
  const start = await file.slice(0, MAGIC.length + 4).arrayBuffer();
  if (start.byteLength < MAGIC.length + 4 || new TextDecoder().decode(start.slice(0, MAGIC.length)) !== MAGIC) throw broken;
  let at = MAGIC.length + 4;
  const length = new DataView(start).getUint32(MAGIC.length, true);
  let header: Header;
  try { header = JSON.parse(await file.slice(at, at + length).text()) as Header; } catch { throw broken; }
  at += length;
  if (!Array.isArray(header.draft?.objects) || !Array.isArray(header.draft.hiddenBuildings) || !Array.isArray(header.assets)) throw broken;
  if (file.size !== at + header.assets.reduce((sum, a) => sum + a.size, 0)) throw broken;
  const assets = header.assets.map(({ meta, size, type }) => {
    const model = file.slice(at, at + size, type);
    at += size;
    return { meta, file: model };
  });
  return { savedAt: header.savedAt, draft: header.draft, content: readContent(header.content), assets };
}

/** Models first: the draft never points at a model that is not stored yet. */
export async function restoreBackup(storage: WorldStorage, backup: Backup): Promise<void> {
  const keep = new Set(backup.assets.map((a) => a.meta.id));
  for (const { meta, file } of backup.assets) await storage.putAsset(meta, file);
  await storage.saveDraft(backup.draft);
  for (const meta of await storage.listAssets()) if (!keep.has(meta.id)) await storage.deleteAsset(meta.id);
}
