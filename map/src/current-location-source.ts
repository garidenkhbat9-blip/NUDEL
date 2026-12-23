import { readMissionPoints, type MissionPoint } from './mission-points';
export type LiveFix = { longitude: number; latitude: number; timestamp: number; accuracy: number };
export type RouteCoordinates = [longitude: number, latitude: number][];
export type LiveLocationStatus = 'ready' | 'inactive' | 'permission-denied' | 'services-disabled'
  | 'requesting-permission' | 'locating' | 'error' | 'stale' | 'poor-accuracy';
const MAX_AGE = 15_000;
const MAX_ACCURACY = 50;
const MAX_ROUTE_POINTS = 25_000;
const browserOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };

function validRouteCoordinates(value: unknown): value is RouteCoordinates {
  return Array.isArray(value) && value.length <= MAX_ROUTE_POINTS
    && value.every(point => Array.isArray(point) && point.length === 2
      && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180
      && Number.isFinite(point[1]) && Math.abs(point[1]) <= 85.051129);
}

const MAX_TERRITORY_CELLS = 20_000;
/** H3 indexes as the app sends them: 15 lowercase or uppercase hex digits. */
function validCells(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= MAX_TERRITORY_CELLS
    && value.every(cell => typeof cell === 'string' && /^[0-9a-f]{15}$/i.test(cell));
}

export function validFix(value: unknown): value is LiveFix {
  if (!value || typeof value !== 'object') return false;
  const fix = value as LiveFix;
  return Number.isFinite(fix.longitude) && Math.abs(fix.longitude) <= 180
    && Number.isFinite(fix.latitude) && Math.abs(fix.latitude) <= 85.051129
    && Number.isFinite(fix.accuracy) && fix.accuracy >= 0 && fix.accuracy <= MAX_ACCURACY
    && Number.isFinite(fix.timestamp) && fix.timestamp > 0
    && Date.now() - fix.timestamp <= MAX_AGE && fix.timestamp <= Date.now() + 5000;
}

function preferPrevious(previous: LiveFix, fix: LiveFix) {
  if (!validFix(previous) || fix.timestamp - previous.timestamp >= 3000
    || fix.accuracy <= previous.accuracy + 8) return false;
  // Keep the more precise real sample briefly when the change is within GPS uncertainty.
  const longitude = ((fix.longitude - previous.longitude + 540) % 360 - 180)
    * Math.cos(fix.latitude * Math.PI / 180);
  const distance = Math.hypot(longitude, fix.latitude - previous.latitude) * 111_320;
  return distance <= Math.min(fix.accuracy, 25);
}

/** Prefer the app bridge; standalone maps use the browser's foreground watch. */
export function watchCurrentLocation(
  onUpdate: (fix: LiveFix | null, status: LiveLocationStatus) => void,
  onRoute: (coordinates: RouteCoordinates) => void = () => {},
  onTerritory: (cells: string[], fresh: string[], others?: string[]) => void = () => {},
  onHostConnected: (post: (message: object) => void) => void = () => {},
  onMissions: (points: MissionPoint[]) => void = () => {},
) {
  const native = (window as Window & { ReactNativeWebView?: { postMessage(data: string): void } }).ReactNativeWebView;
  let parentOrigin = '';
  try { parentOrigin = new URL(document.referrer).origin; } catch { /* Standalone / no referrer. */ }
  let watch: number | undefined;
  let fallback: ReturnType<typeof setTimeout> | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let hostSeen = false;
  let browserRequest = false;
  let last: LiveFix | null = null;
  let connected = false;

  function stopBrowser() {
    if (watch !== undefined) navigator.geolocation?.clearWatch(watch);
    watch = undefined;
  }
  function clear(status: LiveLocationStatus) {
    clearTimeout(expiry);
    last = null;
    onUpdate(null, status);
  }
  function publish(fix: LiveFix) {
    if (last && (fix.timestamp < last.timestamp || preferPrevious(last, fix))) return;
    last = fix;
    onUpdate(fix, 'ready');
    clearTimeout(expiry);
    expiry = setTimeout(() => clear('stale'), Math.max(0, MAX_AGE - (Date.now() - fix.timestamp)));
  }
  function receiveBrowserPosition(position: GeolocationPosition) {
    if (stopped || hostSeen || document.hidden) return;
    const { longitude, latitude, accuracy } = position.coords;
    const fix = { longitude, latitude, accuracy, timestamp: position.timestamp };
    if (validFix(fix)) publish(fix);
    else if (Number.isFinite(accuracy) && accuracy > MAX_ACCURACY) clear('poor-accuracy');
  }
  function browserError(error: GeolocationPositionError) {
    if (stopped || hostSeen || document.hidden) return;
    if (error.code === 1) {
      stopBrowser();
      clear('permission-denied');
    } else if (!validFix(last)) clear('error');
  }
  function startBrowser() {
    if (stopped || hostSeen || document.hidden || watch !== undefined) return;
    if (!navigator.geolocation) { clear('services-disabled'); return; }
    try {
      watch = navigator.geolocation.watchPosition(receiveBrowserPosition, browserError, browserOptions);
    } catch { clear('error'); }
  }
  function scheduleFallback(delay: number) {
    clearTimeout(fallback);
    fallback = setTimeout(startBrowser, delay);
  }
  function receive(event: MessageEvent) {
    // Native WebView dispatches on document (Android) or window (iOS).
    // Browser messages must come from the actual embedding parent and its origin.
    if (native) {
      if (event.source && event.source !== window) return;
      if (event.origin && event.origin !== location.origin) return;
    } else if (window.parent === window || !parentOrigin
      || event.source !== window.parent || event.origin !== parentOrigin) return;
    let data;
    try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
    if (!data || data.version !== 1) return;
    if (!['nudel.route', 'nudel.territory', 'nudel.location', 'nudel.missions'].includes(data.type)) return;
    // The host's first valid reply completes the readiness handshake.
    if (!connected) { connected = true; onHostConnected(post); }
    if (data.type === 'nudel.route') {
      if (validRouteCoordinates(data.coordinates)) onRoute(data.coordinates);
      return;
    }
    if (data.type === 'nudel.territory') {
      // `others` is optional: messages from older apps leave it out.
      if (validCells(data.cells) && validCells(data.fresh)
        && (data.others === undefined || validCells(data.others))) {
        onTerritory(data.cells, data.fresh, data.others);
      }
      return;
    }
    if (data.type === 'nudel.missions') {
      const points = readMissionPoints(data.points);
      if (points) onMissions(points);
      return;
    }
    if (data.type !== 'nudel.location') return;
    const status: LiveLocationStatus = data.status;
    if (!['ready', 'inactive', 'permission-denied', 'services-disabled', 'requesting-permission',
      'locating', 'error', 'stale', 'poor-accuracy'].includes(status)) return;
    if (status === 'ready' && !validFix(data.location)) return;
    if (!hostSeen) last = null;
    hostSeen = true;
    clearTimeout(fallback);
    stopBrowser();
    if (document.hidden) { clear('inactive'); return; }
    if (status === 'ready') {
      publish(data.location);
    } else {
      clear(status);
    }
  }
  function post(message: object) {
    if (stopped) return;
    if (native) native.postMessage(JSON.stringify(message));
    else if (window.parent !== window && parentOrigin) window.parent.postMessage(message, parentOrigin);
  }
  function postToHost(type: 'nudel.location.ready' | 'nudel.location.request') {
    post({ type, version: 1 });
  }
  function refresh() {
    if (stopped || document.hidden) return;
    postToHost('nudel.location.request');
    if (hostSeen) return;
    if (watch === undefined) { startBrowser(); return; }
    if (browserRequest) return;
    browserRequest = true;
    navigator.geolocation.getCurrentPosition(position => {
      browserRequest = false;
      receiveBrowserPosition(position);
    }, error => {
      browserRequest = false;
      browserError(error);
    }, browserOptions);
  }
  function visibility() {
    if (document.hidden) { clearTimeout(fallback); stopBrowser(); clear('inactive'); }
    else { postToHost('nudel.location.ready'); scheduleFallback(1500); }
  }
  window.addEventListener('message', receive);
  document.addEventListener('message', receive as EventListener);
  document.addEventListener('visibilitychange', visibility);
  postToHost('nudel.location.ready');
  scheduleFallback(native || window.parent !== window ? 1500 : 0);
  function stop() {
    stopped = true;
    stopBrowser();
    clearTimeout(fallback);
    clearTimeout(expiry);
    window.removeEventListener('message', receive);
    document.removeEventListener('message', receive as EventListener);
    document.removeEventListener('visibilitychange', visibility);
  }
  return { stop, refresh };
}
