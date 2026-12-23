import { AppState } from 'react-native';
import {
  getPendingActivities,
  getSyncedRunCount,
  markStoredActivitiesSynced,
} from '@/location/run-storage';
import { supabase } from '@/supabase/client';
import {
  createEnsureUserId,
  isNetworkError,
  syncPendingActivities,
  type ActivityRow,
  type UploadResult,
} from './activity-sync-core';

export type CloudSyncStatus = {
  state: 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'disabled';
  /** Runs on this device already stored in the cloud. */
  synced: number;
};

const RETRY_MS = 60_000;

let status: CloudSyncStatus = { state: supabase ? 'idle' : 'disabled', synced: 0 };
const listeners = new Set<(status: CloudSyncStatus) => void>();
let running: Promise<void> | null = null;
let again = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function setStatus(next: CloudSyncStatus) {
  status = next;
  for (const listener of listeners) listener(status);
}

export function getCloudSyncStatus() {
  return status;
}

export function subscribeCloudSync(listener: (status: CloudSyncStatus) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Uses the saved session, or signs in anonymously. No sign-in screen.
 * Overlapping calls (app start, sync, foreground) share one sign-in.
 */
const signIn = supabase ? createEnsureUserId(supabase.auth) : null;
async function ensureUserId(): Promise<string> {
  if (!signIn) throw new Error('Supabase is not configured.');
  return signIn();
}

/**
 * Signs in when the app opens, before any run is synced, so the map can ask
 * the server for territory. Offline or failing: quiet, tried again on the
 * next foreground.
 */
function signInQuietly() {
  if (!signIn) return;
  ensureUserId().catch(error => console.log(`[NUDEL sync] sign-in skipped: ${messageOf(error)}`));
}

async function upload(rows: ActivityRow[]): Promise<UploadResult> {
  if (!supabase) return { ok: false, offline: false, message: 'Supabase is not configured.' };
  try {
    const userId = await ensureUserId();
    const { error } = await supabase
      .from('activities')
      .upsert(rows.map(row => ({ ...row, user_id: userId })), { onConflict: 'id', ignoreDuplicates: true });
    if (!error) return { ok: true };
    const message = `${error.message} ${error.details ?? ''}`.trim();
    return { ok: false, offline: isNetworkError(message), message };
  } catch (error) {
    const message = messageOf(error);
    return { ok: false, offline: isNetworkError(message), message };
  }
}

async function readSyncedCount() {
  return getSyncedRunCount().catch(() => status.synced);
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    requestCloudSync();
  }, RETRY_MS);
}

async function syncOnce() {
  if (!supabase) {
    setStatus({ state: 'disabled', synced: await readSyncedCount() });
    return;
  }
  setStatus({ state: 'syncing', synced: await readSyncedCount() });
  try {
    const outcome = await syncPendingActivities(
      { listPending: getPendingActivities, markSynced: markStoredActivitiesSynced },
      upload,
    );
    const synced = await readSyncedCount();
    if (outcome.state !== 'synced') {
      console.log(`[NUDEL sync] ${outcome.state}: ${outcome.message}`);
      scheduleRetry();
    }
    setStatus({ state: outcome.state, synced });
  } catch (error) {
    // Local database trouble: report quietly, never crash the app.
    console.log(`[NUDEL sync] failed: ${messageOf(error)}`);
    setStatus({ state: 'error', synced: await readSyncedCount() });
    scheduleRetry();
  }
}

/** Sends every finished, unsent run. Safe to call often; calls never overlap. */
export function requestCloudSync(): void {
  if (running) {
    again = true;
    return;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().catch(() => undefined).finally(() => { running = null; });
}

/** Asks the server to forget a run deleted on this phone. Quiet when offline or not allowed. */
export function deleteCloudRun(id: string): void {
  if (!supabase) return;
  const client = supabase;
  void ensureUserId().then(async userId => {
    const { error } = await client.from('activities').delete().eq('id', id).eq('user_id', userId);
    if (error) console.log(`[NUDEL sync] run not deleted from the cloud: ${error.message}`);
  }).catch(error => console.log(`[NUDEL sync] run not deleted from the cloud: ${messageOf(error)}`));
}

/** Called once when the app opens: syncs now and whenever it returns to the foreground. */
export function startCloudSync(): void {
  if (started) return;
  started = true;
  signInQuietly();
  requestCloudSync();
  AppState.addEventListener('change', state => {
    if (state !== 'active') return;
    signInQuietly();
    requestCloudSync();
  });
}
