import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import type { LocationObject } from 'expo-location';
import { normalizeLocation } from './foreground-location';
import { appendLocationToStoredActiveRun } from './run-storage';

export const BACKGROUND_LOCATION_TASK = 'nudel-background-run-location';

type LocationTaskData = { locations?: LocationObject[] };

TaskManager.defineTask<LocationTaskData>(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.error('[NUDEL background GPS task]', error.message);
    throw error;
  }
  if (!data?.locations?.length) return;

  for (const location of data.locations) {
    const reading = normalizeLocation(location);
    if (!reading) continue;
    await appendLocationToStoredActiveRun(
      reading.latitude,
      reading.longitude,
      reading.accuracy,
      reading.timestamp,
      reading.speed,
    );
  }
});

export async function startBackgroundRunTracking() {
  if (!await TaskManager.isAvailableAsync()) {
    throw new Error('Background location requires an installed development build.');
  }
  if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) return;
  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 1000,
    distanceInterval: 5,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Гүйлт бичигдэж байна',
      notificationBody: 'Зам чинь хадгалагдаж байна. NUDEL рүү буцах бол дарна уу.',
      notificationColor: '#70E1BD',
      killServiceOnDestroy: false,
    },
  });
}

export async function stopBackgroundRunTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }
}
