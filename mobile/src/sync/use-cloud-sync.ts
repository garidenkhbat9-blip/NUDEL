import { useSyncExternalStore } from 'react';
import { getCloudSyncStatus, subscribeCloudSync, type CloudSyncStatus } from './activity-sync';

/** One short, honest line about the cloud copy. null before the first check. */
export function cloudSyncLabel(status: CloudSyncStatus): string | null {
  switch (status.state) {
    case 'idle': return null;
    case 'syncing':
    case 'synced': return `Cloud: ${status.synced} гүйлт хадгалагдсан`;
    case 'offline': return 'Cloud: интернэт холбогдоогүй';
    case 'error': return 'Cloud: хадгалж чадсангүй, дахин оролдоно';
    case 'disabled': return 'Cloud: тохируулаагүй';
  }
}

export function useCloudSyncLabel(): string | null {
  return cloudSyncLabel(useSyncExternalStore(subscribeCloudSync, getCloudSyncStatus, getCloudSyncStatus));
}
