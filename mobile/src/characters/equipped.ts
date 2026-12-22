import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseSavedRunner, RUNNER_STORAGE_KEY, type SavedRunner } from './contracts.mjs';

type Equipped = { saved: SavedRunner | null; portrait?: string; name?: string };
const empty: Equipped = { saved: null };
let state = empty, hydration: Promise<void> | undefined, generation = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => state;
const serverSnapshot = () => empty;
function notify(value: Equipped) { state = value; listeners.forEach(listener => listener()); }

export async function publishEquipped(saved: SavedRunner) {
  const current = ++generation;
  // Keep the heavy packaged catalog off the initial navigation path unless a save exists.
  const { getCharacterRepository } = await import('./catalog');
  const repo = getCharacterRepository();
  const { entries } = await repo.discover();
  const runner = await repo.restore(saved, entries);
  const entry = entries.find(item => item.characterId === saved.selection.characterId)!;
  let portrait: string | undefined;
  // Outfits change the whole look, so the portrait shows the one being worn.
  const images = require('../../assets/characters/outfits.json') as Record<string, string>;
  try { portrait = images[`${entry.assetVersion}/${saved.selection.outfitId}`] ?? await repo.thumbnail(entry); } catch { /* Keep a readable identity if its portrait is missing. */ }
  if (current === generation) notify({ saved, portrait, name: runner.manifest.name });
}
function hydrate() {
  hydration ??= (async () => {
    const current = generation;
    try {
      const saved = parseSavedRunner(await AsyncStorage.getItem(RUNNER_STORAGE_KEY));
      if (saved && current === generation) await publishEquipped(saved);
    } catch { /* No invented equipped identity for missing or invalid storage. */ }
  })();
  return hydration;
}
export function useEquippedRunner() {
  const value = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => { void hydrate(); }, []);
  return value;
}
