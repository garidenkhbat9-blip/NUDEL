import { useEffect, useMemo, useRef } from 'react';
import { WebView } from 'react-native-webview';
import type { ViewerSurfaceProps } from './viewer-types';

export function ViewerSurface({ html, sendRef, onMessage, onFailure }: ViewerSurfaceProps) {
  const ref = useRef<WebView<object>>(null);
  const source = useMemo(() => ({ html, baseUrl: 'about:blank' }), [html]);
  useEffect(() => {
    sendRef.current = raw => ref.current?.injectJavaScript(`window.__NUDEL_RECEIVE__ && window.__NUDEL_RECEIVE__(${JSON.stringify(raw)});true;`);
    return () => { sendRef.current = null; };
  }, [sendRef]);
  return <WebView<object> ref={ref} source={source} style={{ flex: 1, backgroundColor: 'transparent' }}
    originWhitelist={['*']} onShouldStartLoadWithRequest={request => request.url === 'about:blank'}
    javaScriptEnabled scrollEnabled={false} bounces={false} overScrollMode="never"
    domStorageEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false}
    allowUniversalAccessFromFileURLs={false} mixedContentMode="never" thirdPartyCookiesEnabled={false}
    javaScriptCanOpenWindowsAutomatically={false} setSupportMultipleWindows={false}
    onMessage={event => onMessage(event.nativeEvent.data)} onError={onFailure}
    onContentProcessDidTerminate={onFailure} onRenderProcessGone={onFailure} />;
}
