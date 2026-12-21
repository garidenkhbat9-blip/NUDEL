/** Host-to-map contract, sent only after the map's version 1 readiness handshake. */
export type MapTerritoryPayload = {
  type: 'nudel.territory';
  version: 1;
  /** H3 cells to draw as owned. */
  cells: string[];
  /** The subset of cells captured for the first time, to highlight. */
  fresh: string[];
  /** Optional: cells other runners have visited, never also in `cells`. */
  others?: string[];
};

export type MapTerritory = { cells: readonly string[]; fresh: readonly string[]; others?: readonly string[] };

export function createMapTerritoryPayload(territory: MapTerritory): MapTerritoryPayload {
  const payload: MapTerritoryPayload = { type: 'nudel.territory', version: 1, cells: [...territory.cells], fresh: [...territory.fresh] };
  if (territory.others) payload.others = [...territory.others];
  return payload;
}
