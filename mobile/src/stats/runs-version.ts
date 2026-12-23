import { useSyncExternalStore } from 'react';

/** Goes up whenever a finished run is saved or deleted, so open screens read the runs again. */
let version = 0;
const listeners = new Set<() => void>();
export function runsChanged(): void { version += 1; listeners.forEach(listener => listener()); }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useRunsVersion = () => useSyncExternalStore(subscribe, () => version, () => 0);
