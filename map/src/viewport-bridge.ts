import type { Map } from 'maplibre-gl';

/** Quiet time after the last `moveend` before the app hears about it. */
export const VIEWPORT_DEBOUNCE_MS = 400;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/**
 * Tells the app which area is on screen (`nudel.viewport` v1), so it can fetch
 * other runners' territory for it. Nothing is sent before the readiness
 * handshake; once it completes, the current view goes out at once, then again
 * 400 ms after the map stops moving.
 */
export function installViewportBridge(map: Map) {
  let post: ((message: object) => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function send() {
    timer = undefined;
    if (!post) return;
    const bounds = map.getBounds();
    post({
      type: 'nudel.viewport',
      version: 1,
      west: round(bounds.getWest(), 6),
      south: round(bounds.getSouth(), 6),
      east: round(bounds.getEast(), 6),
      north: round(bounds.getNorth(), 6),
      zoom: round(map.getZoom(), 2),
    });
  }
  function moved() {
    if (!post) return;
    clearTimeout(timer);
    timer = setTimeout(send, VIEWPORT_DEBOUNCE_MS);
  }
  map.on('moveend', moved);
  map.once('remove', () => {
    post = undefined;
    clearTimeout(timer);
    map.off('moveend', moved);
  });

  /** Called once, when the host's first message completes the handshake. */
  return function connected(sender: (message: object) => void) {
    post = sender;
    clearTimeout(timer);
    send();
  };
}
