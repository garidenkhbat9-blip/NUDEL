import { describe, expect, it } from "vitest";
import { nudelAsset, nudelMapOrigin } from "../src/config";

describe("nudel map origin", () => {
  it("reads the map files from the Studio's own site by default", () => {
    expect(nudelAsset("/styles/night.json", {})).toBe("/styles/night.json");
  });
  it("uses a configured origin without a trailing slash", () => {
    expect(nudelMapOrigin({ VITE_NUDEL_MAP_ORIGIN: "https://staging.example.dev/ " })).toBe("https://staging.example.dev");
    expect(nudelAsset("data/a.geojson", { VITE_NUDEL_MAP_ORIGIN: "https://x.dev/" })).toBe("https://x.dev/data/a.geojson");
  });
  it("ignores a blank setting", () => {
    expect(nudelMapOrigin({ VITE_NUDEL_MAP_ORIGIN: "  " })).toBe("");
  });
});
