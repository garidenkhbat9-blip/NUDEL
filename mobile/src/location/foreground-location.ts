import type { LocationObject, LocationOptions, LocationSubscription } from 'expo-location';

export const STALE_AFTER_MS = 15_000;
export const MAX_ACCURACY_METERS = 50;
const FIX_TIMEOUT_MS = 20_000;

/** Degrees, meters, degrees clockwise from north, m/s, and Unix milliseconds. */
export type LocationReading = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  timestamp: number;
};

export type LocationStatus = 'inactive' | 'requesting-permission' | 'locating' | 'ready'
  | 'permission-denied' | 'services-disabled' | 'stale' | 'poor-accuracy' | 'error';

export type ForegroundLocationState = {
  status: LocationStatus;
  /** The measured fix. This is what gets recorded. */
  location: LocationReading | null;
  /** The same fix with a smoothed position, for drawing the marker only. */
  display: LocationReading | null;
  canAskAgain: boolean | null;
  servicesEnabled: boolean | null;
  error: string | null;
};

export const INACTIVE_LOCATION: ForegroundLocationState = {
  status: 'inactive', location: null, display: null, canAskAgain: null, servicesEnabled: null, error: null,
};

type LocationProvider = Pick<typeof import('expo-location'),
  'getForegroundPermissionsAsync' | 'requestForegroundPermissionsAsync'
  | 'hasServicesEnabledAsync' | 'getCurrentPositionAsync' | 'watchPositionAsync'>;

type Clock = {
  now: () => number;
  everySecond: (callback: () => void) => () => void;
};
const clock: Clock = {
  now: Date.now,
  everySecond(callback) {
    const timer = setInterval(callback, 1000);
    return () => clearInterval(timer);
  },
};

function nonnegative(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

export function normalizeLocation(raw: LocationObject, now = Date.now()): LocationReading | null {
  const { latitude, longitude, accuracy, heading, speed } = raw.coords;
  if (raw.mocked || !Number.isFinite(latitude) || Math.abs(latitude) > 90
    || !Number.isFinite(longitude) || Math.abs(longitude) > 180
    || !Number.isFinite(raw.timestamp) || raw.timestamp <= 0 || raw.timestamp > now + 5000) return null;
  const direction = nonnegative(heading);
  return {
    latitude, longitude, accuracy: nonnegative(accuracy),
    heading: direction !== null && direction < 360 ? direction : null,
    speed: nonnegative(speed), timestamp: raw.timestamp,
  };
}

export function readingStatus(reading: LocationReading, now = Date.now()): LocationStatus {
  if (now - reading.timestamp > STALE_AFTER_MS) return 'stale';
  if (reading.accuracy === null || reading.accuracy > MAX_ACCURACY_METERS) return 'poor-accuracy';
  return 'ready';
}

type SmoothedPosition = { reading: LocationReading; variance: number };

/**
 * Accuracy-weighted Kalman step for the marker. Variances are in square meters:
 * a precise fix pulls the marker strongly, a vague one barely moves it.
 */
export function smoothPosition(previous: SmoothedPosition | null, fix: LocationReading): SmoothedPosition {
  const measured = Math.max(1, fix.accuracy ?? MAX_ACCURACY_METERS) ** 2;
  const restart = { reading: fix, variance: measured };
  if (!previous) return restart;
  const elapsedMs = fix.timestamp - previous.reading.timestamp;
  if (elapsedMs < 0 || elapsedMs > STALE_AFTER_MS) return restart;

  // Expect little movement while standing and follow closely while running.
  const drift = fix.speed === null ? 3 : Math.max(0.5, fix.speed * 2);
  const predicted = previous.variance + drift ** 2 * elapsedMs / 1000;
  const north = fix.latitude - previous.reading.latitude;
  const east = (fix.longitude - previous.reading.longitude + 540) % 360 - 180;
  const meters = Math.hypot(north, east * Math.cos(fix.latitude * Math.PI / 180)) * 111_320;
  // Too far to be noise: the old estimate is wrong, so do not drag behind it.
  if (meters > 3 * Math.sqrt(predicted + measured)) return restart;

  const gain = predicted / (predicted + measured);
  return {
    reading: {
      ...fix,
      latitude: previous.reading.latitude + north * gain,
      longitude: (previous.reading.longitude + east * gain + 540) % 360 - 180,
    },
    variance: (1 - gain) * predicted,
  };
}

/**
 * Lets Android offer its improved-accuracy dialog once per app launch. The dialog
 * pauses the app, which restarts GPS, so asking every time would loop when declined.
 */
export function askForImprovedAccuracyOnce<Provider extends Pick<LocationProvider,
  'getCurrentPositionAsync' | 'watchPositionAsync'>>(provider: Provider): Provider {
  let asked = false;
  return {
    ...provider,
    getCurrentPositionAsync: (options: LocationOptions) => provider.getCurrentPositionAsync({
      ...options, mayShowUserSettingsDialog: false,
    }),
    async watchPositionAsync(options: LocationOptions, ...callbacks: [
      (location: LocationObject) => void, ((reason: string) => void)?]) {
      const quiet = { ...options, mayShowUserSettingsDialog: false };
      if (asked || !options.mayShowUserSettingsDialog) return provider.watchPositionAsync(quiet, ...callbacks);
      asked = true;
      // Declining the dialog rejects the watch; plain GPS still works without it.
      return provider.watchPositionAsync(options, ...callbacks)
        .catch(() => provider.watchPositionAsync(quiet, ...callbacks));
    },
  };
}

/** One foreground session. Cleanup also disposes subscriptions that resolve after stop. */
export function startForegroundLocation(
  provider: LocationProvider,
  onChange: (state: ForegroundLocationState) => void,
  options: LocationOptions,
  requestAgain = false,
  time: Clock = clock,
) {
  let stopped = false;
  let canRead = false;
  let currentRequest: Promise<void> | undefined;
  let subscription: LocationSubscription | undefined;
  let clearTimer: (() => void) | undefined;
  let checking = false;
  let lastHealthCheck = time.now();
  let startedAt = time.now();
  let state = { ...INACTIVE_LOCATION };
  let smoothed: SmoothedPosition | null = null;

  function publish(patch: Partial<ForegroundLocationState>) {
    if (stopped) return;
    const next = { ...state, ...patch };
    if (Object.keys(next).some(key => next[key as keyof typeof next] !== state[key as keyof typeof state])) {
      state = next;
      onChange(state);
    }
  }
  function stop() {
    stopped = true;
    subscription?.remove();
    subscription = undefined;
    clearTimer?.();
    clearTimer = undefined;
  }
  function fail(status: LocationStatus, error: string) {
    publish({ status, error });
    stop();
  }
  function receive(raw: LocationObject) {
    if (stopped) return;
    const location = normalizeLocation(raw, time.now());
    if (!location) {
      // Never replace a real fix with mocked/invalid coordinates.
      if (!state.location) publish({ status: 'error', error: 'No valid device location received.' });
      return;
    }
    // The initial one-shot request can finish after a newer watch callback.
    if (state.location && location.timestamp < state.location.timestamp) return;
    const status = readingStatus(location, time.now());
    // Fixes that are withheld from the map must not steer its marker either.
    if (status === 'ready') smoothed = smoothPosition(smoothed, location);
    publish({ location, display: smoothed?.reading ?? null, status, error: null });
  }
  function refresh() {
    if (stopped) return false;
    // Permission acquisition already starts a one-shot fix once it can read.
    if (canRead && !currentRequest) {
      currentRequest = provider.getCurrentPositionAsync(options).then(receive).catch(() => {
        if (!stopped && (!state.location || readingStatus(state.location, time.now()) !== 'ready')) {
          publish({ status: 'error', error: 'Could not get the current location. Waiting for live GPS.' });
          void checkHealth();
        }
      }).finally(() => { currentRequest = undefined; });
    }
    return true;
  }
  async function checkHealth() {
    if (checking || stopped) return;
    checking = true;
    try {
      const [permission, servicesEnabled] = await Promise.all([
        provider.getForegroundPermissionsAsync(), provider.hasServicesEnabledAsync(),
      ]);
      if (stopped) return;
      publish({ canAskAgain: permission.canAskAgain, servicesEnabled });
      if (!permission.granted) fail('permission-denied', 'Foreground location permission is denied.');
      else if (!servicesEnabled) fail('services-disabled', 'Location services are disabled.');
    } catch {
      if (!stopped) fail('error', 'Could not check location availability. Retry to reconnect.');
    } finally {
      checking = false;
    }
  }
  async function start() {
    publish({ status: 'requesting-permission' });
    try {
      let permission = await provider.getForegroundPermissionsAsync();
      if (stopped) return;
      if (!permission.granted && permission.canAskAgain && (permission.status === 'undetermined' || requestAgain)) {
        permission = await provider.requestForegroundPermissionsAsync();
      }
      if (stopped) return;
      publish({ canAskAgain: permission.canAskAgain });
      if (!permission.granted) {
        fail('permission-denied', 'Foreground location permission is denied.');
        return;
      }
      const servicesEnabled = await provider.hasServicesEnabledAsync();
      if (stopped) return;
      publish({ servicesEnabled });
      if (!servicesEnabled) {
        fail('services-disabled', 'Location services are disabled.');
        return;
      }
      publish({ status: 'locating', error: null });
      canRead = true;
      startedAt = lastHealthCheck = time.now();
      clearTimer = time.everySecond(() => {
        if (state.location) {
          const status = readingStatus(state.location, time.now());
          if (status === 'stale') publish({ status });
        } else if (time.now() - startedAt >= FIX_TIMEOUT_MS) {
          publish({ status: 'error', error: 'Location acquisition timed out. Waiting for a live GPS fix.' });
        }
        if (time.now() - lastHealthCheck >= 5000) {
          lastHealthCheck = time.now();
          void checkHealth();
        }
      });
      // Watch immediately: a slow one-shot request must not delay live updates.
      void provider.watchPositionAsync(options, receive, reason => {
        if (!stopped) {
          publish({ status: 'error', error: reason || 'Live location updates failed.' });
          void checkHealth();
        }
      }).then(watch => {
        if (stopped) watch.remove();
        else subscription = watch;
      }).catch(() => {
        if (!stopped) fail('error', 'Could not subscribe to live location. Retry to reconnect.');
      });
      // Late results from Expo's one-shot request are ignored after cleanup.
      refresh();
    } catch {
      if (!stopped) fail('error', 'Could not start foreground location. Retry to reconnect.');
    }
  }
  void start();
  return { stop, refresh };
}
