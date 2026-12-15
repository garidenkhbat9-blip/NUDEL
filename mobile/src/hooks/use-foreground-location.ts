import {
  type ForegroundLocationState,
  INACTIVE_LOCATION,
  askForImprovedAccuracyOnce,
  startForegroundLocation,
} from "@/location/foreground-location";
import { createMapLocationPayload } from "@/location/map-location-payload";
import * as Location from "expo-location";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScreenActive } from "./use-screen-active";

let permissionRequest:
  | ReturnType<typeof Location.requestForegroundPermissionsAsync>
  | undefined;
const provider = askForImprovedAccuracyOnce({
  getForegroundPermissionsAsync: Location.getForegroundPermissionsAsync,
  hasServicesEnabledAsync: Location.hasServicesEnabledAsync,
  getCurrentPositionAsync: Location.getCurrentPositionAsync,
  watchPositionAsync: Location.watchPositionAsync,
  requestForegroundPermissionsAsync() {
    permissionRequest ??= Location.requestForegroundPermissionsAsync().finally(
      () => {
        permissionRequest = undefined;
      },
    );
    return permissionRequest;
  },
});

export function useForegroundLocation({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const screenActive = useScreenActive();
  const active = enabled && screenActive;
  const [attempt, setAttempt] = useState(0);
  const session = useMemo(() => ({ active, attempt }), [active, attempt]);
  const [snapshot, setSnapshot] = useState<{
    session: typeof session;
    state: ForegroundLocationState;
  } | null>(null);
  const handledAttempt = useRef(0);
  const refreshSession = useRef<
    ReturnType<typeof startForegroundLocation>["refresh"] | null
  >(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const refresh = useCallback(() => {
    if (active && refreshSession.current?.() === false) retry();
  }, [active, retry]);

  useEffect(() => {
    if (!session.active) return;
    const requestAgain = handledAttempt.current !== session.attempt;
    handledAttempt.current = session.attempt;
    const location = startForegroundLocation(
      provider,
      (state) => setSnapshot({ session, state }),
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000,
        distanceInterval: 0,
        mayShowUserSettingsDialog: true,
      },
      requestAgain,
    );
    refreshSession.current = location.refresh;
    return () => {
      refreshSession.current = null;
      location.stop();
    };
  }, [session]);

  // A resumed/retried session cannot expose the previous session's fix, even
  // during the render before its effect starts or its permission check settles.
  const current =
    active && snapshot?.session === session
      ? snapshot.state
      : INACTIVE_LOCATION;
  return {
    ...current,
    retry,
    refresh,
    bridgePayload: createMapLocationPayload(current),
  };
}
