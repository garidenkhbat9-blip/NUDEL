import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { palette } from '@/theme/tokens';
import { MAP_SOURCE, MAP_URL } from './map-config';
import { MapStatus } from './map-status';
import { useForegroundLocation } from '@/hooks/use-foreground-location';
import { createMapRoutePayload, type MapLocationPayload } from '@/location/map-location-payload';
import type { RecordedRoutePoint } from '@/location/route-recording';
import { createMapTerritoryPayload, type MapTerritory } from '@/territory/map-territory-payload';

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
  // v14 defaults P to undefined; an explicit object keeps the TS6 props intersection valid.
  const webview = useRef<WebView<object>>(null);
  const [error, setError] = useState('');
  const [locationReady, setLocationReady] = useState(false);
  const { bridgePayload, refresh } = useForegroundLocation({
    enabled: locationReady && locationPayload === undefined,
  });
  const payload = JSON.stringify(locationPayload ?? bridgePayload);
  const routePayload = JSON.stringify(createMapRoutePayload(route));
  const territoryPayload = territory ? JSON.stringify(createMapTerritoryPayload(territory)) : null;
  useEffect(() => {
    if (locationReady) webview.current?.postMessage(payload);
  }, [locationReady, payload]);
  useEffect(() => {
    if (locationReady) webview.current?.postMessage(routePayload);
  }, [locationReady, routePayload]);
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
          }
        } catch { /* Ignore unrelated map messages. */ }
      }}
      renderLoading={() => <MapStatus />}
      onError={event => setError(event.nativeEvent.description)}
      onHttpError={event => setError(`HTTP ${event.nativeEvent.statusCode}`)}
      onContentProcessDidTerminate={() => setError('The city renderer was interrupted.')}
      onRenderProcessGone={() => setError('The city renderer was interrupted.')}
    />
    {!!error && <MapStatus error={error} onRetry={reload} />}
  </View>;
}
const styles = StyleSheet.create({ frame: { flex: 1, backgroundColor: palette.midnight } });
export default memo(WorldMap);
