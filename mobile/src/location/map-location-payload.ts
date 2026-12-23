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

/** Points of the open "visit" missions, for the map to flag. */
export type MapMissionsPayload = {
  type: 'nudel.missions';
  version: 1;
  points: { lng: number; lat: number; label: string; done: boolean }[];
};

export function createMapMissionsPayload(missions: readonly { points: readonly { lng: number; lat: number }[] }[]): MapMissionsPayload {
  return {
    type: 'nudel.missions', version: 1,
    points: missions.flatMap(mission => mission.points.map((point, index) => ({ ...point, label: String(index + 1), done: false }))).slice(0, 60),
  };
}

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
