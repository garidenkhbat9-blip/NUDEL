// The published-world code lives in NUDEL/studio (one copy for the Studio and the map) and is
// bundled from there (vite.config.ts alias). The map only calls these few entry points.
declare module "@nudel/studio/world/published" {
  export function readPublishedWorld(json: unknown): { objects: unknown[] } | null;
  export function masksOf(world: unknown): { id?: number; polygon: [number, number][][] }[];
}
declare module "@nudel/studio/world/tile-mask" {
  export function maskTile(data: ArrayBuffer, z: number, x: number, y: number,
    masks: readonly { id?: number; polygon: [number, number][][] }[]): ArrayBuffer;
}
declare module "@nudel/studio/world/player" {
  export function readPublishedWorld(json: unknown): { objects: unknown[] } | null;
  export function mountPublishedWorld(map: import("maplibre-gl").Map, world: { objects: unknown[] }, base: string): () => void;
}
