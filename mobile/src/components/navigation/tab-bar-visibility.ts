import { useSyncExternalStore } from 'react';

/** The Run screen hides the bottom bar while a run is being recorded. */
let hidden = false;
const listeners = new Set<() => void>();

export function setTabBarHidden(value: boolean) {
  if (hidden === value) return;
  hidden = value;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTabBarHidden() {
  return useSyncExternalStore(subscribe, () => hidden, () => hidden);
}
