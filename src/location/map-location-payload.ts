import { type ForegroundLocationState, type LocationReading, readingStatus } from './foreground-location';
import type { RecordedRoutePoint } from './route-recording';

/** Host-to-map contract, sent only after the map's version 1 readiness handshake. */
export type MapLocationPayload = {
  type: 'nudel.location';
  version: 1;
  status: ForegroundLocationState['status'];
  /** Smoothed position; accuracy is the measured radius in meters, for the accuracy circle. */
  location: LocationReading | null;
};

export type MapRoutePayload = {
  type: 'nudel.route';
  version: 1;
  coordinates: [longitude: number, latitude: number][];
};

export function createMapLocationPayload(state: ForegroundLocationState, now = Date.now()): MapLocationPayload {
  // Recheck freshness at serialization time, even if the last hook render was ready.
  const status = state.status === 'ready' && state.location ? readingStatus(state.location, now) : state.status;
  return {
    type: 'nudel.location', version: 1, status,
    location: status === 'ready' ? state.display : null,
  };
}

export function createMapRoutePayload(route: readonly RecordedRoutePoint[]): MapRoutePayload {
  return {
    type: 'nudel.route',
    version: 1,
    coordinates: route.map(({ longitude, latitude }) => [longitude, latitude]),
  };
}
