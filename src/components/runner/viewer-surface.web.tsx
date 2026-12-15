import { useEffect, useRef } from 'react';
import type { ViewerSurfaceProps } from './viewer-types';

export function ViewerSurface({ html, sendRef, onMessage, onFailure }: ViewerSurfaceProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ onMessage });
  useEffect(() => { callbacks.current = { onMessage }; }, [onMessage]);
  useEffect(() => {
    // Opaque sandbox origin requires '*'; the receiver checks parent source, host origin and session.
    sendRef.current = raw => ref.current?.contentWindow?.postMessage(raw, '*');
    const receive = (event: MessageEvent) => {
      if (event.source === ref.current?.contentWindow && event.origin === 'null' && typeof event.data === 'string') callbacks.current.onMessage(event.data);
    };
    window.addEventListener('message', receive);
    return () => { sendRef.current = null; window.removeEventListener('message', receive); };
  }, [sendRef]);
  return <iframe ref={ref} title="Interactive 3D runner" srcDoc={html} sandbox="allow-scripts" onError={onFailure}
    style={{ border: 0, width: '100%', height: '100%', display: 'block', background: 'transparent' }} />;
}
