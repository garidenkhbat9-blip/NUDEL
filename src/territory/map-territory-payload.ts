/** Host-to-map contract, sent only after the map's version 1 readiness handshake. */
export type MapTerritoryPayload = {
  type: 'nudel.territory';
  version: 1;
  /** H3 cells to draw as owned. */
  cells: string[];
  /** The subset of cells captured for the first time, to highlight. */
  fresh: string[];
};

export type MapTerritory = { cells: readonly string[]; fresh: readonly string[] };

export function createMapTerritoryPayload(territory: MapTerritory): MapTerritoryPayload {
  return { type: 'nudel.territory', version: 1, cells: [...territory.cells], fresh: [...territory.fresh] };
}
