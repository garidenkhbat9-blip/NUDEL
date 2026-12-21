// The polyfill (loaded by ./cells) must run before h3-js loads.
import './cells';
import { cellToLatLng } from 'h3-js';
import { useEffect, useMemo, useState } from 'react';
import type { MapTerritory } from './map-territory-payload';

/**
 * Territory from the server for the area on screen, merged with this device's
 * own cells. Pure logic first; the React hook at the end wires it together.
 * Nothing here touches React Native, Supabase or SQLite directly: those come
 * in through `RemoteCellsSource`, so the logic runs under `node --test`.
 */

/** The map draws res 12 cells only from this zoom; below it the server is not asked. */
export const REMOTE_MIN_ZOOM = 15;
/** A fetched area is reused for this long. */
export const REMOTE_CACHE_MS = 60_000;
/** Each side of the visible area grows by this share, so small pans stay in the cache. */
export const REMOTE_BOUNDS_MARGIN = 0.1;
/** Most cells sent to the map in one message (the server also returns at most 8000). */
export const MAX_MESSAGE_CELLS = 8000;

export type Bounds = { west: number; south: number; east: number; north: number };
export type MapViewport = Bounds & { zoom: number };
/** One row of `get_cells_in_bbox`. */
export type ServerCell = { id: string; visited_by_me: boolean };
export type MergedTerritory = { cells: string[]; others: string[]; fresh: string[] };

const H3_ID = /^[0-9a-f]{15}$/i;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** A valid `nudel.viewport` v1 message as a viewport; anything else is null. */
export function parseViewportMessage(message: unknown): MapViewport | null {
  if (!message || typeof message !== 'object') return null;
  const { type, version, west, south, east, north, zoom } = message as Record<string, unknown>;
  if (type !== 'nudel.viewport' || version !== 1) return null;
  if (![west, south, east, north, zoom].every(isNumber)) return null;
  const box = { west, south, east, north, zoom } as MapViewport;
  if (!(box.west < box.east && box.south < box.north)) return null;
  if (box.west < -180 || box.east > 180 || box.south < -90 || box.north > 90) return null;
  if (box.zoom < 0 || box.zoom > 22) return null;
  return box;
}

export function sameViewport(a: MapViewport | null, b: MapViewport | null) {
  return a === b || (!!a && !!b && a.west === b.west && a.south === b.south
    && a.east === b.east && a.north === b.north && a.zoom === b.zoom);
}

/** Grows each side by `margin` of the width or height, clamped to the world. */
export function expandBounds(bounds: Bounds, margin = REMOTE_BOUNDS_MARGIN): Bounds {
  const width = (bounds.east - bounds.west) * margin;
  const height = (bounds.north - bounds.south) * margin;
  return {
    west: Math.max(-180, bounds.west - width),
    south: Math.max(-90, bounds.south - height),
    east: Math.min(180, bounds.east + width),
    north: Math.min(90, bounds.north + height),
  };
}

export function containsBounds(outer: Bounds, inner: Bounds) {
  return inner.west >= outer.west && inner.east <= outer.east
    && inner.south >= outer.south && inner.north <= outer.north;
}

/** The cells whose centre lies inside the bounds. */
export function cellsInBounds(cells: Iterable<string>, bounds: Bounds): string[] {
  const inside: string[] = [];
  for (const cell of cells) {
    try {
      const [latitude, longitude] = cellToLatLng(cell);
      if (longitude >= bounds.west && longitude <= bounds.east
        && latitude >= bounds.south && latitude <= bounds.north) inside.push(cell);
    } catch { /* Not a valid cell: skip it. */ }
  }
  return inside;
}

/**
 * cells = the server's "visited by me" ∪ this device's own cells, so runs not
 * yet synced still count as yours. others = the rest of the server's cells,
 * minus anything in cells. fresh is kept only where it is in cells.
 */
export function mergeTerritory(
  server: readonly ServerCell[],
  local: Iterable<string>,
  fresh: Iterable<string> = [],
): MergedTerritory {
  const cells = new Set<string>();
  for (const row of server) if (row.visited_by_me === true) cells.add(row.id);
  for (const cell of local) cells.add(cell);
  const others = new Set<string>();
  for (const row of server) if (row.visited_by_me === false && !cells.has(row.id)) others.add(row.id);
  const freshCells = new Set<string>();
  for (const cell of fresh) if (cells.has(cell)) freshCells.add(cell);
  return { cells: [...cells], others: [...others], fresh: [...freshCells] };
}

/** At most `max` cells in one message: your own first, then others. */
export function limitTerritory(territory: MergedTerritory, max = MAX_MESSAGE_CELLS): MergedTerritory {
  if (territory.cells.length + territory.others.length <= max) return territory;
  const cells = territory.cells.slice(0, max);
  const kept = new Set(cells);
  return {
    cells,
    others: territory.others.slice(0, max - cells.length),
    fresh: territory.fresh.filter(cell => kept.has(cell)),
  };
}

export function sameTerritory(a: MergedTerritory | null, b: MergedTerritory | null) {
  const same = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((cell, i) => cell === y[i]);
  return a === b || (!!a && !!b && same(a.cells, b.cells) && same(a.others, b.others) && same(a.fresh, b.fresh));
}

/** Keeps only well-formed rows from the server. */
export function parseServerCells(data: unknown): ServerCell[] {
  if (!Array.isArray(data)) return [];
  return data.filter((row): row is ServerCell => !!row && typeof row === 'object'
    && typeof row.id === 'string' && H3_ID.test(row.id) && typeof row.visited_by_me === 'boolean');
}

export type LoadResult = {
  /** Server rows for the area; [] when the server was not or could not be asked. */
  server: ServerCell[];
  /** The area these rows cover, also used to pick this device's own cells. */
  bounds: Bounds;
  source: 'zoomed-out' | 'recording' | 'cache' | 'server' | 'failed';
};

/**
 * Asks the server for a viewport, at most once per area and minute. Every call
 * gets a newer request id; an answer that arrives after a newer call is
 * dropped (null), so an old answer never replaces a newer one.
 */
export function createRemoteCellsLoader({
  fetchCells,
  now = Date.now,
  log = message => console.log(`[NUDEL cells] ${message}`),
}: {
  fetchCells: (bounds: Bounds) => Promise<ServerCell[]>;
  now?: () => number;
  log?: (message: string) => void;
}) {
  let requestId = 0;
  let cache: { bounds: Bounds; server: ServerCell[]; at: number } | null = null;

  async function load(viewport: MapViewport, { recording = false } = {}): Promise<LoadResult | null> {
    const id = ++requestId;
    const expanded = expandBounds(viewport);
    if (viewport.zoom < REMOTE_MIN_ZOOM) return { server: [], bounds: expanded, source: 'zoomed-out' };
    const covered = !!cache && containsBounds(cache.bounds, viewport);
    if (recording) {
      // No network while running: reuse what is cached, whatever its age.
      return covered ? { server: cache!.server, bounds: cache!.bounds, source: 'cache' }
        : { server: [], bounds: expanded, source: 'recording' };
    }
    if (covered && now() - cache!.at < REMOTE_CACHE_MS) {
      return { server: cache!.server, bounds: cache!.bounds, source: 'cache' };
    }
    try {
      const server = await fetchCells(expanded);
      if (id !== requestId) return null;
      cache = { bounds: expanded, server, at: now() };
      return { server, bounds: expanded, source: 'server' };
    } catch (error) {
      if (id !== requestId) return null;
      // Quietly: no cells from others this time; the next viewport tries again.
      log(`not loaded: ${error instanceof Error ? error.message : String(error)}`);
      return { server: [], bounds: expanded, source: 'failed' };
    }
  }

  return {
    load,
    /** Forget the cached area, e.g. after a run reached the server. */
    invalidate() { cache = null; },
    /** True when there is a cached area older than the cache time. */
    isStale() { return !!cache && now() - cache.at >= REMOTE_CACHE_MS; },
  };
}

/** What the hook needs from the outside world; see remote-cells-source.ts. */
export type RemoteCellsSource = {
  fetchCells: (bounds: Bounds) => Promise<ServerCell[]>;
  /** Every cell this device has captured (territory_cells_local). */
  readLocalCells: () => Promise<string[]>;
  /** Calls back after a run has been synced to the server. Returns unsubscribe. */
  onRunsSynced: (listener: () => void) => () => void;
  /** Calls back when the app returns to the foreground. Returns unsubscribe. */
  onForeground: (listener: () => void) => () => void;
};

/**
 * The territory to send to the map for the current viewport, or `fallback`
 * (the old behaviour) until the map has reported a viewport.
 */
export function useRemoteTerritory({
  viewport,
  recording,
  fallback,
  source,
}: {
  viewport: MapViewport | null;
  recording: boolean;
  /** The run's own territory, if one is on display: its fresh cells glow. */
  fallback?: MapTerritory;
  source: RemoteCellsSource;
}): MapTerritory | undefined {
  // One loader per map: its request ids and cache belong to this map's viewports.
  const [loader] = useState(() => createRemoteCellsLoader({ fetchCells: source.fetchCells }));
  const [tick, setTick] = useState(0);
  const [merged, setMerged] = useState<MergedTerritory | null>(null);
  const fallbackCells = fallback?.cells;
  const fallbackFresh = fallback?.fresh;

  useEffect(() => {
    const synced = source.onRunsSynced(() => { loader.invalidate(); setTick(value => value + 1); });
    const foreground = source.onForeground(() => { if (loader.isStale()) setTick(value => value + 1); });
    return () => { synced(); foreground(); };
  }, [loader, source]);

  useEffect(() => {
    if (!viewport) return;
    let active = true;
    (async () => {
      const result = await loader.load(viewport, { recording });
      if (!result || !active) return;
      const local = await source.readLocalCells().catch(error => {
        console.log(`[NUDEL cells] local cells not read: ${String(error)}`);
        return [] as string[];
      });
      if (!active) return;
      const mine = cellsInBounds(local, result.bounds);
      const next = limitTerritory(mergeTerritory(result.server, [...mine, ...(fallbackCells ?? [])], fallbackFresh));
      // Only a change reaches the map.
      setMerged(current => sameTerritory(current, next) ? current : next);
    })().catch(error => console.log(`[NUDEL cells] ${String(error)}`));
    return () => { active = false; };
  }, [loader, viewport, recording, tick, source, fallbackCells, fallbackFresh]);

  return useMemo(() => merged ?? fallback, [merged, fallback]);
}
