import { Marker, type Map } from 'maplibre-gl';

export type MissionPoint = { lng: number; lat: number; label: string; done: boolean };
const MOST = 60;

/** Points of the app's open missions (`nudel.missions` v1); null when the message is malformed. */
export function readMissionPoints(value: unknown): MissionPoint[] | null {
  if (!Array.isArray(value) || value.length > MOST) return null;
  const points: MissionPoint[] = [];
  for (const point of value) {
    if (!point || typeof point !== 'object') return null;
    const { lng, lat, label, done } = point as Record<string, unknown>;
    if (typeof lng !== 'number' || typeof lat !== 'number' || !(Math.abs(lng) <= 180) || !(Math.abs(lat) <= 85)) return null;
    points.push({ lng, lat, label: typeof label === 'string' ? label.slice(0, 3) : '', done: done === true });
  }
  return points;
}

/** Small gold flags where a mission wants the runner to go. Ordinary map markers: nothing is drawn while there are none. */
export function installMissionPoints(map: Map) {
  let markers: Marker[] = [];
  return (points: MissionPoint[]) => {
    for (const marker of markers) marker.remove();
    markers = points.map(point => {
      const element = document.createElement('div');
      element.className = 'mission-point';
      element.dataset.done = String(point.done);
      element.textContent = point.done ? '✓' : point.label;
      return new Marker({ element, anchor: 'bottom' }).setLngLat([point.lng, point.lat]).addTo(map);
    });
  };
}
