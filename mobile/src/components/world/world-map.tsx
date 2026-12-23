import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { palette } from '@/theme/tokens';
import { openVisits, useProgress } from '@/progress/store';
import { MAP_SOURCE, MAP_URL } from './map-config';
import { MapStatus } from './map-status';
import { useForegroundLocation } from '@/hooks/use-foreground-location';
import { createMapMissionsPayload, createMapRoutePayload, type MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { createMapTerritoryPayload, type MapTerritory } from '@/territory/map-territory-payload';
import { parseViewportMessage, sameViewport, useRemoteTerritory, type MapViewport } from '@/territory/remote-cells';
import { remoteCellsSource } from '@/territory/remote-cells-source';

function WorldMap({
  locationPayload,
  route = [],
  territory,
  recording = false,
}: {
  locationPayload?: MapLocationPayload;
  route?: readonly RecordedRoutePoint[];
  /** Sent to the map only when given. */
  territory?: MapTerritory;
  /** While a run records, the server is not asked for territory (battery). */
  recording?: boolean;
}) {
  // v14 defaults P to undefined; an explicit object keeps the TS6 props intersection valid.
  const webview = useRef<WebView<object>>(null);
  const [error, setError] = useState('');
  const [locationReady, setLocationReady] = useState(false);
  const { bridgePayload, refresh } = useForegroundLocation({
    enabled: locationReady && locationPayload === undefined,
  });
  const payload = JSON.stringify(locationPayload ?? bridgePayload);
  const routePayload = JSON.stringify(createMapRoutePayload(route));
  const progress = useProgress();
  const missionsPayload = JSON.stringify(createMapMissionsPayload(openVisits(progress)));
  // The map reports what is on screen (`nudel.viewport`); territory for it comes from
  // this device and the server. Until then the given territory is sent as before.
  const [viewport, setViewport] = useState<MapViewport | null>(null);
  const shownTerritory = useRemoteTerritory({ viewport, recording, fallback: territory, source: remoteCellsSource });
  const territoryPayload = shownTerritory ? JSON.stringify(createMapTerritoryPayload(shownTerritory)) : null;
  useEffect(() => {
    if (locationReady) webview.current?.postMessage(payload);
  }, [locationReady, payload]);
  useEffect(() => {
    if (locationReady) webview.current?.postMessage(routePayload);
  }, [locationReady, routePayload]);
  useEffect(() => {
    if (locationReady) webview.current?.postMessage(missionsPayload);
  }, [locationReady, missionsPayload]);
  useEffect(() => {
    if (locationReady && territoryPayload) webview.current?.postMessage(territoryPayload);
  }, [locationReady, territoryPayload]);
  function reload() { setError(''); webview.current?.reload(); }
  return <View style={styles.frame}>
    <WebView<object> ref={webview} source={MAP_SOURCE} style={styles.frame}
      javaScriptEnabled domStorageEnabled startInLoadingState
      geolocationEnabled
      onLoadStart={() => setLocationReady(false)}
      onMessage={event => {
        // Only send GPS to the configured map after its receiver announces readiness.
        if (event.nativeEvent.url.split(/[?#]/)[0].replace(/\/$/, '') !== MAP_URL) return;
        try {
          const message = JSON.parse(event.nativeEvent.data);
          if (message?.version !== 1) return;
          if (message.type === 'nudel.location.ready') {
            setLocationReady(true);
            webview.current?.postMessage(payload);
            webview.current?.postMessage(routePayload);
            if (territoryPayload) webview.current?.postMessage(territoryPayload);
          } else if (message.type === 'nudel.location.request') {
            if (locationPayload === undefined) refresh();
            else webview.current?.postMessage(payload);
            webview.current?.postMessage(routePayload);
            if (territoryPayload) webview.current?.postMessage(territoryPayload);
          } else if (message.type === 'nudel.viewport') {
            // Invalid values are skipped silently.
            const next = parseViewportMessage(message);
            if (next) setViewport(current => sameViewport(current, next) ? current : next);
          }
        } catch { /* Ignore unrelated map messages. */ }
      }}
      renderLoading={() => <MapStatus />}
      onError={event => setError(event.nativeEvent.description)}
      onHttpError={event => setError(`HTTP ${event.nativeEvent.statusCode}`)}
      onContentProcessDidTerminate={() => setError('Утас зургийг зогсоосон тул дахин нээнэ.')}
      onRenderProcessGone={() => setError('Утас зургийг зогсоосон тул дахин нээнэ.')}
    />
    {!!error && <MapStatus error={error} onRetry={reload} />}
  </View>;
}
const styles = StyleSheet.create({ frame: { flex: 1, backgroundColor: palette.midnight } });
export default memo(WorldMap);
