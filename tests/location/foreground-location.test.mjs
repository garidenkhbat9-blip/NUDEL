import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';

// Bundle only the location modules in memory; no app, renderer, or native runtime.
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/location/foreground-location"; export * from "./src/location/map-location-payload";',
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const { startForegroundLocation, normalizeLocation, smoothPosition, askForImprovedAccuracyOnce, createMapLocationPayload, INACTIVE_LOCATION } =
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const granted = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' };
const denied = { ...granted, status: 'denied', granted: false };
const raw = (timestamp, coords = {}) => ({
  timestamp, coords: { latitude: 47.91, longitude: 106.91, accuracy: 8, heading: 90, speed: 2, ...coords },
});

function harness(overrides = {}, requestAgain = false) {
  let now = 100_000;
  let tick;
  let callback, errorCallback;
  let removed = 0, requests = 0, watches = 0, currentRequests = 0;
  const states = [];
  const current = deferred();
  const provider = {
    getForegroundPermissionsAsync: async () => granted,
    requestForegroundPermissionsAsync: async () => { requests++; return granted; },
    hasServicesEnabledAsync: async () => true,
    getCurrentPositionAsync: options => {
      currentRequests++;
      assert.equal(options.accuracy, 4);
      return current.promise;
    },
    watchPositionAsync: async (options, receive, error) => {
      assert.equal(options.accuracy, 4);
      watches++; callback = receive; errorCallback = error;
      return { remove() { removed++; } };
    },
    ...overrides,
  };
  const { stop, refresh } = startForegroundLocation(provider, state => states.push(state), { accuracy: 4 }, requestAgain, {
    now: () => now,
    everySecond(fn) { tick = fn; return () => { tick = undefined; }; },
  });
  return {
    provider, states, current, stop, refresh,
    get state() { return states.at(-1); },
    get counts() { return { removed, requests, watches, currentRequests }; },
    get ticking() { return !!tick; },
    receive(value) { callback(value); },
    error(message) { errorCallback(message); },
    advance(ms) { now += ms; tick?.(); },
  };
}

test('requests permission, starts high-accuracy current request and live watch', async () => {
  let permitted = false;
  const h = harness({ getForegroundPermissionsAsync: async () => permitted ? granted : { ...denied, status: 'undetermined' } });
  await flush();
  permitted = true;
  assert.deepEqual(h.counts, { removed: 0, requests: 1, watches: 1, currentRequests: 1 });
  assert.equal(h.state.location, null);
  h.current.resolve(raw(100_000));
  await flush();
  assert.equal(h.state.status, 'ready');
  assert.deepEqual(h.state.location, {
    latitude: 47.91, longitude: 106.91, accuracy: 8, heading: 90, speed: 2, timestamp: 100_000,
  });
  h.receive(raw(101_000, { speed: 3 }));
  assert.equal(h.state.location.speed, 3);
  h.stop();
  assert.equal(h.counts.removed, 1);
  assert.equal(h.ticking, false);
});

test('denial and disabled services never start GPS or fabricate a position', async () => {
  for (const [overrides, status] of [
    [{ getForegroundPermissionsAsync: async () => ({ ...denied, canAskAgain: false }) }, 'permission-denied'],
    [{ hasServicesEnabledAsync: async () => false }, 'services-disabled'],
  ]) {
    const h = harness(overrides);
    await flush();
    assert.equal(h.state.status, status);
    assert.equal(h.state.location, null);
    assert.equal(h.counts.watches, 0);
    assert.equal(h.counts.currentRequests, 0);
    assert.equal(h.counts.requests, 0);
    assert.equal(createMapLocationPayload(h.state).location, null);
    h.stop();
  }
});

test('retry may request denied permission only when the OS permits asking again', async () => {
  for (const canAskAgain of [false, true]) {
    const h = harness({ getForegroundPermissionsAsync: async () => ({ ...denied, canAskAgain }) }, true);
    await flush();
    assert.equal(h.counts.requests, Number(canAskAgain));
    assert.equal(h.counts.watches, Number(canAskAgain));
    h.stop();
  }
});

test('watch is not blocked by a slow one-shot; late older one-shot cannot overwrite it', async () => {
  const h = harness();
  await flush();
  h.receive(raw(101_000));
  h.current.resolve(raw(100_000, { latitude: 20 }));
  await flush();
  assert.equal(h.state.location.timestamp, 101_000);
  assert.equal(h.state.location.latitude, 47.91);
  h.stop();
});

test('refresh coalesces one-shot requests and keeps the existing watch', async () => {
  const h = harness();
  await flush();
  assert.equal(h.refresh(), true);
  assert.equal(h.counts.currentRequests, 1);
  h.current.resolve(raw(100_000));
  await flush();
  h.refresh();
  h.refresh();
  assert.equal(h.counts.currentRequests, 2);
  assert.equal(h.counts.watches, 1);
  h.stop();
  assert.equal(h.refresh(), false);
});

test('poor/unknown accuracy and stale readings are withheld from bridge; fresh fix recovers', async () => {
  const h = harness();
  await flush();
  for (const accuracy of [51, null, -1]) {
    h.receive(raw(100_000, { accuracy }));
    assert.equal(h.state.status, 'poor-accuracy');
    assert.equal(createMapLocationPayload(h.state, 100_000).location, null);
  }
  h.receive(raw(100_000, { accuracy: 50 }));
  assert.equal(h.state.status, 'ready');
  assert.equal(createMapLocationPayload(h.state, 115_001).location, null);
  h.advance(16_000);
  await flush();
  assert.equal(h.state.status, 'stale');
  h.receive(raw(116_000));
  assert.equal(h.state.status, 'ready');
  const payload = createMapLocationPayload(h.state, 116_000);
  assert.equal(payload.type, 'nudel.location');
  assert.deepEqual(JSON.parse(JSON.stringify(payload)).location, h.state.location);
  h.stop();
});

test('service shutdown or permission revocation while watching stops the subscription', async () => {
  for (const status of ['services-disabled', 'permission-denied']) {
    const h = harness();
    await flush();
    h.receive(raw(100_000));
    if (status === 'services-disabled') h.provider.hasServicesEnabledAsync = async () => false;
    else h.provider.getForegroundPermissionsAsync = async () => denied;
    h.advance(5000);
    await flush();
    assert.equal(h.state.status, status);
    assert.equal(h.counts.removed, 1);
    assert.equal(h.ticking, false);
    assert.equal(createMapLocationPayload(h.state, 105_000).location, null);
    h.stop();
    assert.equal(h.counts.removed, 1);
  }
});

test('stop during permission request prevents subsequent GPS requests', async () => {
  const permission = deferred();
  const h = harness({
    getForegroundPermissionsAsync: () => permission.promise,
  });
  const count = h.states.length;
  h.stop();
  permission.resolve(granted);
  await flush();
  assert.equal(h.states.length, count);
  assert.equal(h.counts.watches, 0);
  assert.equal(h.counts.currentRequests, 0);
});

test('stop removes late subscription and ignores late watch/current callbacks', async () => {
  const pendingWatch = deferred();
  let receive, removed = 0;
  const h = harness({ watchPositionAsync: (_, callback) => { receive = callback; return pendingWatch.promise; } });
  await flush();
  const count = h.states.length;
  h.stop();
  pendingWatch.resolve({ remove() { removed++; } });
  receive(raw(100_000));
  h.current.resolve(raw(100_000));
  await flush();
  assert.equal(removed, 1);
  assert.equal(h.states.length, count);
  assert.equal(h.ticking, false);
});

test('current fix failure and timeout remain recoverable by live updates', async () => {
  const h = harness();
  await flush();
  h.current.reject(new Error('GPS unavailable'));
  await flush();
  assert.equal(h.state.status, 'error');
  h.advance(20_000);
  await flush();
  assert.match(h.state.error, /timed out/);
  assert.equal(h.state.location, null);
  h.receive(raw(120_000));
  assert.equal(h.state.status, 'ready');
  assert.equal(h.state.error, null);
  h.stop();
});

test('watch startup failure cleans timers and ignores current result', async () => {
  const h = harness({ watchPositionAsync: async () => { throw new Error('Unavailable'); } });
  await flush();
  assert.equal(h.state.status, 'error');
  assert.equal(h.ticking, false);
  h.current.resolve(raw(100_000));
  await flush();
  assert.equal(h.state.location, null);
  h.stop();
});

test('watch callback errors invalidate bridge coordinates and a later fix recovers', async () => {
  const h = harness();
  await flush();
  h.receive(raw(100_000));
  h.error('Position unavailable');
  await flush();
  assert.equal(h.state.status, 'error');
  assert.equal(createMapLocationPayload(h.state, 100_000).location, null);
  h.receive(raw(101_000));
  assert.equal(h.state.status, 'ready');
  h.stop();
});

test('invalid/mocked positions are rejected; unavailable motion fields remain null; real zero is valid', () => {
  for (const value of [
    raw(100_000, { latitude: NaN }), raw(100_000, { latitude: 91 }),
    raw(100_000, { longitude: Infinity }), raw(100_000, { longitude: -181 }),
    raw(NaN), raw(0), raw(106_000), { ...raw(100_000), mocked: true },
  ]) assert.equal(normalizeLocation(value, 100_000), null);
  assert.deepEqual(normalizeLocation(raw(100_000, { latitude: 0, longitude: 0, accuracy: null, speed: -1, heading: -1 }), 100_000), {
    latitude: 0, longitude: 0, accuracy: null, speed: null, heading: null, timestamp: 100_000,
  });
  assert.equal(normalizeLocation(raw(100_000, { heading: 360 }), 100_000).heading, null);
  assert.equal(createMapLocationPayload(INACTIVE_LOCATION).location, null);
});

const METER = 1 / 111_320;
const fixAt = (meters, second, accuracy = 8, speed = 0) => ({
  latitude: 47.91 + meters * METER, longitude: 106.91, accuracy, heading: null, speed, timestamp: 100_000 + second * 1000,
});
const metersOf = smoothed => (smoothed.reading.latitude - 47.91) / METER;

test('smoothing steadies a standing marker and weighs each fix by its accuracy', () => {
  let state = smoothPosition(null, fixAt(0, 0));
  assert.equal(metersOf(state), 0);
  const positions = [];
  for (let second = 1; second <= 60; second++) {
    state = smoothPosition(state, fixAt(second % 2 ? 6 : -6, second));
    positions.push(metersOf(state));
  }
  assert.ok(Math.max(...positions.slice(10).map(Math.abs)) < 1.5, 'the 12 m raw jumps must nearly vanish');

  const base = smoothPosition(null, fixAt(0, 0));
  const precise = metersOf(smoothPosition(base, fixAt(10, 1, 4)));
  const vague = metersOf(smoothPosition(base, fixAt(10, 1, 40)));
  assert.ok(precise > 7 && vague < 1, `${precise} / ${vague}`);
});

test('smoothing keeps up with a runner and restarts after a real jump or a long gap', () => {
  let state = smoothPosition(null, fixAt(0, 0, 8, 3));
  for (let second = 1; second <= 60; second++) state = smoothPosition(state, fixAt(second * 3, second, 8, 3));
  assert.ok(180 - metersOf(state) < 4, `lag ${180 - metersOf(state)} m`);

  const base = smoothPosition(null, fixAt(0, 0));
  assert.ok(Math.abs(metersOf(smoothPosition(base, fixAt(200, 1))) - 200) < 0.01);
  assert.ok(Math.abs(metersOf(smoothPosition(base, fixAt(5, 16))) - 5) < 0.01);

  const west = { ...fixAt(0, 1), longitude: -179.99999 };
  const across = smoothPosition({ reading: { ...fixAt(0, 0), longitude: 179.99999 }, variance: 64 }, west).reading.longitude;
  assert.ok(Math.abs(across) > 179.9999 && Math.abs(across) <= 180);
});

test('the map gets the smoothed position with the measured accuracy; recording keeps the raw fix', async () => {
  const h = harness();
  await flush();
  h.receive(raw(100_000, { speed: 0 }));
  h.receive(raw(101_000, { latitude: 47.91 + 8 * METER, accuracy: 12, speed: 0 }));
  assert.equal(h.state.location.latitude, 47.91 + 8 * METER);
  const { location } = createMapLocationPayload(h.state, 101_000);
  assert.ok(location.latitude > 47.91 && location.latitude < 47.91 + 4 * METER);
  assert.equal(location.accuracy, 12);
  assert.equal(location.timestamp, 101_000);

  // A weak fix neither shows nor drags the marker.
  const before = h.state.display;
  h.receive(raw(102_000, { latitude: 47.92, accuracy: 80 }));
  assert.equal(h.state.status, 'poor-accuracy');
  assert.equal(createMapLocationPayload(h.state, 102_000).location, null);
  assert.deepEqual(h.state.display, before);
  h.stop();
});

test('the improved-accuracy dialog is offered once, and declining it still starts GPS', async () => {
  const asked = [];
  const provider = askForImprovedAccuracyOnce({
    getCurrentPositionAsync: async options => { asked.push(['current', options.mayShowUserSettingsDialog]); },
    watchPositionAsync: async options => {
      asked.push(['watch', options.mayShowUserSettingsDialog]);
      if (options.mayShowUserSettingsDialog) throw new Error('declined');
      return { remove() {} };
    },
  });
  const options = { accuracy: 6, mayShowUserSettingsDialog: true };
  await provider.getCurrentPositionAsync(options);
  assert.ok((await provider.watchPositionAsync(options, () => {})).remove);
  await provider.watchPositionAsync(options, () => {});
  assert.deepEqual(asked, [['current', false], ['watch', true], ['watch', false], ['watch', false]]);
});
