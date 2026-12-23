import { expect, it } from "vitest";
import { createBackup, readBackup, restoreBackup } from "../src/director/backup";
import { emptyContent } from "../src/director/content";
import { MemoryStorage } from "../src/world/objects/storage";
import type { AssetMeta } from "../src/world/objects/model";

const meta = (id: string) => ({ id, name: id, fileName: `${id}.glb`, bytes: 3, createdAt: id }) as unknown as AssetMeta;

it("brings back the draft, the content and every model byte for byte", async () => {
  const from = new MemoryStorage();
  await from.putAsset(meta("one"), new Blob([new Uint8Array([1, 2, 3])]));
  await from.putAsset(meta("two"), new Blob([new Uint8Array([9, 8])]));
  await from.saveDraft({ objects: [], hiddenBuildings: [{ id: 1, lng: 0, lat: 0, height: 5 }] });
  const content = { ...emptyContent(), environment: { time: "night" as const, mountains: false } };
  const { file } = await createBackup(from, content, new Date(0));

  const to = new MemoryStorage();
  await to.putAsset(meta("stale"), new Blob(["x"]));
  const backup = await readBackup(file);
  await restoreBackup(to, backup);
  expect(backup.content).toEqual(content);
  expect((await to.loadDraft()).hiddenBuildings).toHaveLength(1);
  expect((await to.listAssets()).map((a) => a.id).sort()).toEqual(["one", "two"]);
  expect([...new Uint8Array(await (await to.getAssetFile("two"))!.arrayBuffer())]).toEqual([9, 8]);
});

it("refuses other files and cut-off backups", async () => {
  await expect(readBackup(new Blob(["hello"]))).rejects.toThrow(/нөөц биш/);
  const from = new MemoryStorage();
  await from.putAsset(meta("one"), new Blob([new Uint8Array(50)]));
  const { file } = await createBackup(from, emptyContent(), new Date(0));
  await expect(readBackup(file.slice(0, file.size - 5))).rejects.toThrow(/гэмтсэн/);
});
