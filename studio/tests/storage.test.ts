import { describe, expect, it, vi } from "vitest";
import { debouncedSaver, MemoryStorage } from "../src/world/objects/storage";
import type { PlacedObject } from "../src/world/objects/model";

const obj = (id: string): PlacedObject => ({ id, assetId: "a", name: id, lng: 0, lat: 0, altitude: 0, heading: 0, pitch: 0, roll: 0, scale: 1, visible: true });

describe("debounced saver", () => {
  it("saves only the latest state after a burst", async () => {
    vi.useFakeTimers();
    const store = new MemoryStorage();
    const save = vi.spyOn(store, "saveDraft");
    const states: string[] = [];
    const saver = debouncedSaver((d) => store.saveDraft(d), (s) => states.push(s), 300);
    saver.schedule({ objects: [obj("a")], hiddenBuildings: [] });
    saver.schedule({ objects: [obj("a"), obj("b")], hiddenBuildings: [{ id: 1, lng: 0, lat: 0, height: 5 }] });
    await vi.advanceTimersByTimeAsync(400);
    expect(save).toHaveBeenCalledTimes(1);
    const draft = await store.loadDraft();
    expect(draft.objects.map((o) => o.id)).toEqual(["a", "b"]);
    expect(draft.hiddenBuildings).toHaveLength(1);
    expect(states.at(-1)).toBe("saved");
    vi.useRealTimers();
  });

  it("reports a failed save", async () => {
    const states: string[] = [];
    const saver = debouncedSaver(() => Promise.reject(new Error("quota")), (s) => states.push(s), 0);
    vi.spyOn(console, "error").mockImplementation(() => {});
    saver.schedule({ objects: [obj("a")], hiddenBuildings: [] });
    await saver.flush();
    expect(states.at(-1)).toBe("error");
  });
});
