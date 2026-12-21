import { AppState } from 'react-native';
import { getLocalTerritoryCells } from '@/location/run-storage';
import { supabase } from '@/supabase/client';
import { getCloudSyncStatus, subscribeCloudSync } from '@/sync/activity-sync';
import { parseServerCells, type Bounds, type RemoteCellsSource } from './remote-cells';

/**
 * Supabase, SQLite and app-state wiring for `useRemoteTerritory`.
 * Uses the session cloud sync already has (anonymous included); it never
 * signs in by itself. Failures are thrown and logged quietly by the loader.
 */
async function fetchCells(bounds: Bounds) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) throw new Error('not signed in yet.');
  const { data, error } = await supabase.rpc('get_cells_in_bbox', {
    min_lng: bounds.west,
    min_lat: bounds.south,
    max_lng: bounds.east,
    max_lat: bounds.north,
  });
  if (error) throw new Error(`${error.message} ${error.details ?? ''}`.trim());
  return parseServerCells(data);
}

/**
 * Fires when the number of runs stored in the cloud goes up, and after a
 * sign-in (a new user's first viewport was refused before it).
 */
function onRunsSynced(listener: () => void) {
  let synced = getCloudSyncStatus().synced;
  const unsubscribe = subscribeCloudSync(status => {
    if (status.state === 'synced' && status.synced > synced) listener();
    synced = Math.max(synced, status.synced);
  });
  // Deferred: Supabase advises against its own calls inside this callback.
  const auth = supabase?.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_IN') setTimeout(listener, 0);
  });
  return () => {
    unsubscribe();
    auth?.data.subscription.unsubscribe();
  };
}

function onForeground(listener: () => void) {
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'active') listener();
  });
  return () => subscription.remove();
}

export const remoteCellsSource: RemoteCellsSource = {
  fetchCells,
  readLocalCells: getLocalTerritoryCells,
  onRunsSynced,
  onForeground,
};
