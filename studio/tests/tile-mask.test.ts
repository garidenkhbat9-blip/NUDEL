import { describe, expect, it } from "vitest";
import { PbfReader } from "pbf";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { fromGeojsonVt } from "@maplibre/vt-pbf";
import { isHidden, maskTile, maskTileRequest, maskedTilesUrl, setMaskFootprints, tilesOf, toTile } from "../src/world/tile-mask";
import type { Polygon } from "../src/world/building-pick";

const Z = 14; const X = 12_057; const Y = 5_670; // a tile over central Ulaanbaatar
const EXTENT = 4096;
const FID = 33107980;
/** Tile-coordinate square as a ring (clockwise in screen space = an outer ring). */
const sq = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
/** The same square in lng/lat (inverse of toTile). */
const toLngLat = ([tx, ty]: [number, number]): [number, number] => {
  const n = 2 ** Z;
  const lng = ((X + tx / EXTENT) / n) * 360 - 180;
  const my = (Y + ty / EXTENT) / n;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
  return [lng, lat];
};
const footprint = (x: number, y: number, s: number): Polygon => [sq(x, y, s).map(toLngLat)];

/** One merged feature: three 5 m buildings (as OpenFreeMap ships them), plus a road layer. */
function tile(): ArrayBuffer {
  const bytes = fromGeojsonVt({
    building: { features: [{ id: 33107980, type: 3, tags: { render_height: 5 }, geometry: [sq(100, 100, 50), sq(1000, 1000, 50), sq(3000, 200, 50)] }] },
    transportation: { features: [{ id: 7, type: 2, tags: { class: "primary" }, geometry: [[[0, 0], [4096, 4096]]] }] },
  }, { version: 2, extent: EXTENT });
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
const read = (data: ArrayBuffer) => new VectorTile(new PbfReader(new Uint8Array(data)));

describe("cutting hidden buildings out of map tiles", () => {
  it("removes only the hidden building of a merged group, keeping its id and the other layers", () => {
    const out = read(maskTile(tile(), Z, X, Y, [{ id: FID, polygon: footprint(1000, 1000, 50) }]));
    const f = out.layers.building.feature(0);
    expect(f.id).toBe(33107980);
    expect(f.properties.render_height).toBe(5);
    const polygons = classifyRings(f.loadGeometry());
    expect(polygons).toHaveLength(2);
    expect(polygons.map((p) => p[0][0].x).sort((a, b) => a - b)).toEqual([100, 3000]);
    expect(out.layers.transportation.length).toBe(1);
  });

  it("never cuts another feature standing on the hidden footprint (a tower on a podium)", () => {
    const data = tile();
    expect(maskTile(data, Z, X, Y, [{ id: 999, polygon: footprint(1000, 1000, 50) }])).toBe(data);
  });

  it("passes tiles without a hidden building through untouched", () => {
    const data = tile();
    expect(maskTile(data, Z, X, Y, [])).toBe(data);
    // A footprint far away (another tile).
    expect(maskTile(data, Z, X, Y, [{ id: FID, polygon: footprint(100_000, 100_000, 50) }])).toBe(data);
  });

  it("drops a feature whose only building is hidden", () => {
    const bytes = fromGeojsonVt({ building: { features: [{ id: 1, type: 3, tags: {}, geometry: [sq(500, 500, 80)] }] } }, { version: 2, extent: EXTENT });
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    expect(read(maskTile(data, Z, X, Y, [{ id: 1, polygon: footprint(500, 500, 80) }])).layers.building?.length ?? 0).toBe(0);
  });

  it("keeps a whole merged block that only contains the hidden building", () => {
    const outer = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }];
    const small = [{ x: 180, y: 180 }, { x: 220, y: 180 }, { x: 220, y: 220 }, { x: 180, y: 220 }, { x: 180, y: 180 }];
    expect(isHidden(outer, small)).toBe(false);
    expect(isHidden(small, small)).toBe(true);
  });

  it("matches a piece by its corners, but not a neighbour sharing one wall", () => {
    const piece = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 0, y: 30 }, { x: 0, y: 0 }];
    // The same piece as another tile carries it (corners off by a unit of rounding).
    const again = piece.map((p) => ({ x: p.x + 1, y: p.y - 1 }));
    const neighbour = [{ x: 40, y: 0 }, { x: 90, y: 0 }, { x: 90, y: 30 }, { x: 40, y: 30 }, { x: 40, y: 0 }];
    expect(isHidden(again, piece)).toBe(true);
    expect(isHidden(neighbour, piece)).toBe(false);
  });

  it("routes only OpenFreeMap vector tiles through the mask", () => {
    expect(maskTileRequest("https://tiles.openfreemap.org/planet/2025/14/1/2.pbf", "Tile")?.url).toBe("studio-tiles://tiles.openfreemap.org/planet/2025/14/1/2.pbf");
    expect(maskTileRequest("https://tiles.openfreemap.org/natural_earth/ne2sr/3/1/2.png", "Tile")).toBeUndefined();
    expect(maskTileRequest("https://tiles.openfreemap.org/planet", "Source")).toBeUndefined();
  });

  it("gives tiles a new URL after each change, and fetches the plain tile", () => {
    const a = maskedTilesUrl("https://tiles.openfreemap.org/planet/x/{z}/{x}/{y}.pbf");
    const b = maskedTilesUrl(a);
    expect(a).toMatch(/\.pbf\?studio-mask=\d+$/);
    expect(b).not.toBe(a);
    expect(b.split("?")[0]).toBe(a.split("?")[0]);
    expect(maskTileRequest(`${b.replace("{z}/{x}/{y}", "14/1/2")}`, "Tile")?.url).toMatch(/^studio-tiles:\/\//);
  });

  it("finds the tiles a footprint lies on, to refresh just those", () => {
    expect(tilesOf(footprint(1000, 1000, 50), [14])).toEqual([{ z: 14, x: X, y: Y }]);
    const p = toTile(toLngLat([1000, 1000]), Z, X, Y, EXTENT);
    expect(p.x).toBeCloseTo(1000, 3);
    expect(p.y).toBeCloseTo(1000, 3);
  });
});

describe("which tiles take the masked path", () => {
  it("sends only tiles over a hidden building through the mask once they are known", () => {
    const at: [number, number] = [106.9176, 47.9189];
    const d = 0.0002;
    setMaskFootprints([{ polygon: [[[at[0] - d, at[1] - d], [at[0] + d, at[1] - d], [at[0] + d, at[1] + d], [at[0] - d, at[1] + d]]] }]);
    const t = toTile(at, 14, 0, 0, 1);
    const over = `https://tiles.openfreemap.org/planet/2025/14/${Math.floor(t.x)}/${Math.floor(t.y)}.pbf?studio-mask=3`;
    const far = `https://tiles.openfreemap.org/planet/2025/14/${Math.floor(t.x) + 5}/${Math.floor(t.y)}.pbf?studio-mask=3`;
    expect(maskTileRequest(over, "Tile")?.url).toBe(`studio-tiles://${over.slice("https://".length)}`);
    expect(maskTileRequest(far, "Tile")?.url).toBe(far.replace("?studio-mask=3", ""));
    setMaskFootprints([]);
    expect(maskTileRequest(over, "Tile")?.url).toBe(over.replace("?studio-mask=3", ""));
  });
});
