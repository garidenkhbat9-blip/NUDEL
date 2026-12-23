import { memo, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { MAP_URL } from './map-config';
import { MapStatus } from './map-status';
import { palette } from '@/theme/tokens';
import { openVisits, useProgress } from '@/progress/store';
import { useForegroundLocation } from '@/hooks/use-foreground-location';
import { createMapMissionsPayload, createMapRoutePayload, type MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { createMapTerritoryPayload, type MapTerritory } from '@/territory/map-territory-payload';

// WebView is native-only. Web previews embed the exact same hosted application.
function WorldMap({
  locationPayload,
  route = [],
  territory,
}: {
  locationPayload?: MapLocationPayload;
  route?: readonly RecordedRoutePoint[];
  /** Sent to the map only when given. */
  territory?: MapTerritory;
}) {
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  const [locationReady, setLocationReady] = useState(false);
  const { bridgePayload, refresh } = useForegroundLocation({
    enabled: locationReady && locationPayload === undefined,
  });
  const payload = JSON.stringify(locationPayload ?? bridgePayload);
  const routePayload = JSON.stringify(createMapRoutePayload(route));
  const progress = useProgress();
  const missionsPayload = JSON.stringify(createMapMissionsPayload(openVisits(progress)));
  const territoryPayload = territory ? JSON.stringify(createMapTerritoryPayload(territory)) : null;
  const externalLocation = locationPayload !== undefined;
  const bridge = useRef({ payload, routePayload, territoryPayload, refresh, externalLocation });
  useEffect(() => {
    bridge.current = { payload, routePayload, territoryPayload, refresh, externalLocation };
  }, [payload, routePayload, territoryPayload, refresh, externalLocation]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== MAP_URL || event.source !== frame.current?.contentWindow) return;
      if (event.data?.version !== 1) return;
      if (event.data.type === 'nudel.location.ready') {
        setLocationReady(true);
        frame.current?.contentWindow?.postMessage(bridge.current.payload, MAP_URL);
        frame.current?.contentWindow?.postMessage(bridge.current.routePayload, MAP_URL);
        if (bridge.current.territoryPayload) frame.current?.contentWindow?.postMessage(bridge.current.territoryPayload, MAP_URL);
      } else if (event.data.type === 'nudel.location.request') {
        if (bridge.current.externalLocation) {
          frame.current?.contentWindow?.postMessage(bridge.current.payload, MAP_URL);
        } else {
          bridge.current.refresh();
        }
        frame.current?.contentWindow?.postMessage(bridge.current.routePayload, MAP_URL);
        if (bridge.current.territoryPayload) frame.current?.contentWindow?.postMessage(bridge.current.territoryPayload, MAP_URL);
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  useEffect(() => {
    if (locationReady) frame.current?.contentWindow?.postMessage(payload, MAP_URL);
  }, [locationReady, payload]);
  useEffect(() => {
    if (locationReady) frame.current?.contentWindow?.postMessage(routePayload, MAP_URL);
  }, [locationReady, routePayload]);
  useEffect(() => {
    if (locationReady) frame.current?.contentWindow?.postMessage(missionsPayload, MAP_URL);
  }, [locationReady, missionsPayload]);
  useEffect(() => {
    if (locationReady && territoryPayload) frame.current?.contentWindow?.postMessage(territoryPayload, MAP_URL);
  }, [locationReady, territoryPayload]);
  return <View style={{ flex: 1, backgroundColor: palette.midnight }}>
    <iframe ref={frame} key={revision} title="NUDEL — 3D хот" src={MAP_URL} allow="fullscreen; geolocation"
      style={{ flex: 1, width: '100%', height: '100%', border: 0, background: palette.midnight }}
      onLoad={() => setLoading(false)} onError={() => { setLoading(false); setError('Connection failed'); }} />
    {loading && <MapStatus />}
    {!!error && <MapStatus error={error} onRetry={() => { setLocationReady(false); setLoading(true); setError(''); setRevision(value => value + 1); }} />}
  </View>;
}
export default memo(WorldMap);
