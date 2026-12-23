import type { LocationReading } from './foreground-location';

export type RecordedRoutePoint = {
  latitude: number;
  longitude: number;
  timestamp: number;
  accuracy: number;
};

/** `resumed_at` is null while the run is still paused. */
export type RunPause = { paused_at: number; resumed_at: number | null };

/** The route in pieces, cut wherever the run was paused: nothing between two pieces was run. */
export function routeSegments<T extends { timestamp: number }>(route: readonly T[], pauses: readonly RunPause[]): T[][] {
  const segments: T[][] = [];
  route.forEach((point, index) => {
    const previous = route[index - 1];
    const cut = !previous || pauses.some(pause => pause.paused_at < point.timestamp && (pause.resumed_at ?? Infinity) > previous.timestamp);
    if (cut) segments.push([point]); else segments[segments.length - 1].push(point);
  });
  return segments;
}

export const MAX_ROUTE_ACCURACY_METERS = 25;
export const MIN_ROUTE_POINT_DISTANCE_METERS = 3;
export const MAX_ROUTE_SPEED_METERS_PER_SECOND = 12;
export const STANDING_SPEED_METERS_PER_SECOND = 0.5;

function isValidPoint(point: LocationReading): point is LocationReading & { accuracy: number } {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 85.051129
    && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180
    && Number.isFinite(point.timestamp) && point.timestamp > 0
    && point.accuracy !== null && Number.isFinite(point.accuracy) && point.accuracy >= 0
    && point.accuracy <= MAX_ROUTE_ACCURACY_METERS;
}

export function distanceBetweenRoutePoints(
  first: Pick<RecordedRoutePoint, 'latitude' | 'longitude'>,
  second: Pick<RecordedRoutePoint, 'latitude' | 'longitude'>,
): number {
  const radians = Math.PI / 180;
  const latitudeDelta = (second.latitude - first.latitude) * radians;
  const longitudeDelta = (second.longitude - first.longitude) * radians;
  const latitude1 = first.latitude * radians;
  const latitude2 = second.latitude * radians;
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
  const bounded = Math.min(1, Math.max(0, haversine));
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

export function appendRoutePoint(
  route: readonly RecordedRoutePoint[],
  reading: LocationReading,
): { route: readonly RecordedRoutePoint[]; distanceAdded: number } {
  if (!isValidPoint(reading)) return { route, distanceAdded: 0 };

  const point: RecordedRoutePoint = {
    latitude: reading.latitude,
    longitude: reading.longitude,
    timestamp: reading.timestamp,
    accuracy: reading.accuracy,
  };
  const previous = route[route.length - 1];
  if (!previous) return { route: [point], distanceAdded: 0 };
  if (point.timestamp <= previous.timestamp) return { route, distanceAdded: 0 };

  const distance = distanceBetweenRoutePoints(previous, point);
  const averageSpeed = distance / ((point.timestamp - previous.timestamp) / 1000);
  // Drift while standing stays inside the accuracy radius. Distance is measured from
  // the last kept point, so real movement is still counted once it leaves that radius.
  const standing = (reading.speed ?? averageSpeed) < STANDING_SPEED_METERS_PER_SECOND
    && distance < point.accuracy;
  if (distance < MIN_ROUTE_POINT_DISTANCE_METERS || standing
    || averageSpeed > MAX_ROUTE_SPEED_METERS_PER_SECOND) {
    return { route, distanceAdded: 0 };
  }

  return { route: [...route, point], distanceAdded: distance };
}
