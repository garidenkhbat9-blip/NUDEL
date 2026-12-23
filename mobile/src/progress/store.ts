import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { parseSavedRunner, RUNNER_STORAGE_KEY } from '@/characters/contracts.mjs';
import { equipRunner } from '@/characters/equipped';
import { MAP_URL } from '@/components/world/map-config';
import { routeSegments } from '@/location/route-recording';
import { getProgressRuns, getStoredRun } from '@/location/run-storage';
import { defaultContent, lookOf, outfitOf, parseContent, type Content } from './content';
import { emptyProgress, isOpen, lookKey, parseProgress, progressKm, settle, type Progress, type ProgressRun } from './progress';

/**
 * Unlocks, missions and events on this phone. The published file is read when the app opens and
 * comes back to the front; offline, the copy read last (or the built-in rules) is used.
 */
const CONTENT_KEY = 'nudel.content.v1', PROGRESS_KEY = 'nudel.progress.v1';
const FETCH_LIMIT_MS = 8000, REFRESH_MS = 5 * 60_000;

export type ProgressState = { ready: boolean; content: Content; progress: Progress; runs: readonly ProgressRun[]; km: number };
const first: ProgressState = { ready: false, content: defaultContent(), progress: emptyProgress(), runs: [], km: 0 };
let state = first, stored: Progress | null = null, started = false, fetchedAt = 0;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function publish(next: Partial<ProgressState>) { state = { ...state, ...next }; listeners.forEach(listener => listener()); }
export const useProgress = () => useSyncExternalStore(subscribe, () => state, () => first);
export const progressNow = () => state;

const read = (key: string) => AsyncStorage.getItem(key).catch(() => null);
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value))
  .catch(error => console.log(`[NUDEL progress] ${key} not saved: ${String(error)}`));

async function fetchContent(): Promise<void> {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), FETCH_LIMIT_MS);
  try {
    const response = await fetch(`${MAP_URL}/world/content.json`, { signal: abort.signal, headers: { 'Cache-Control': 'no-cache' } });
    // Before the first publish the site answers with its own page, which is not JSON.
    const json: unknown = response.ok ? await response.json() : null;
    const content = parseContent(json);
    if (!content) return;
    fetchedAt = Date.now();
    publish({ content });
    await write(CONTENT_KEY, json);
  } catch (error) {
    console.log(`[NUDEL progress] content not read, using the saved copy: ${String(error)}`);
  } finally { clearTimeout(timer); }
}

async function apply(): Promise<void> {
  const runs = Platform.OS === 'web' ? [] : await getProgressRuns();
  const worn = parseSavedRunner(await read(RUNNER_STORAGE_KEY))?.selection;
  const { progress } = await settle(stored, runs, state.content, Date.now(), async id => {
    const run = await getStoredRun(id);
    return run ? routeSegments(run.route, run.pauses) : [];
  }, !stored && worn ? [lookKey(worn.characterId, lookOf(worn.outfitId))] : []);
  if (JSON.stringify(progress) !== JSON.stringify(stored)) await write(PROGRESS_KEY, progress);
  stored = progress;
  publish({ ready: true, progress, runs, km: progressKm(runs, progress) });
  // Nobody has to choose before the first run: the free runner is worn from the start.
  if (!worn && progress.looks[0]) {
    const [runner, look] = progress.looks[0].split(':');
    await equipRunner(runner, outfitOf(Number(look)));
  }
}
/** Counts the runs again. Calls take turns; a failure leaves everything as it was. */
export function settleRuns(): Promise<void> {
  const turn = queue.then(apply).catch(error => console.log(`[NUDEL progress] not counted: ${String(error)}`));
  queue = turn;
  return turn;
}

/** Called once when the app opens. */
export function startProgress(): void {
  if (started) return;
  started = true;
  queue = queue.then(async () => {
    stored = parseProgress(await read(PROGRESS_KEY));
    try {
      const content = parseContent(JSON.parse(await read(CONTENT_KEY) ?? 'null'));
      if (content) publish({ content });
    } catch { /* the built-in rules */ }
  });
  void settleRuns();
  void fetchContent().then(settleRuns);
  AppState.addEventListener('change', next => {
    if (next === 'active' && Date.now() - fetchedAt > REFRESH_MS) void fetchContent().then(settleRuns);
  });
}

/** Open missions that send the runner somewhere. */
export const openVisits = ({ content, progress }: ProgressState) =>
  content.missions.filter(mission => mission.kind === 'visit' && !progress.missions[mission.id] && isOpen(mission, content, Date.now()));

/** The celebration of one unlocked look has been seen. */
export function celebrated(key: string): Promise<void> {
  const turn = queue.then(async () => {
    if (!stored) return;
    stored = { ...stored, celebrate: stored.celebrate.filter(item => item !== key) };
    publish({ progress: stored });
    await write(PROGRESS_KEY, stored);
  });
  queue = turn;
  return turn;
}
