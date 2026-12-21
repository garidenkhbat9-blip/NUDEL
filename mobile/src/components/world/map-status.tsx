import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Action, Body, Label } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { palette } from '@/theme/tokens';

export function MapStatus({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return <View style={styles.overlay} accessibilityLiveRegion="polite">
    {error ? <Icon name="world" size={38} color={palette.mint} /> : <ActivityIndicator size="small" color={palette.mint} />}
    <Label dark style={{ color: palette.pearl }}>{error ? 'YOUR WORLD IS STILL HERE.' : 'OPENING YOUR WORLD'}</Label>
    <Body dark style={{ textAlign: 'center' }}>{error ? 'The city couldn’t connect. Check your connection and try again.' : 'A little city. A world of possibility.'}</Body>
    {/* The WebView's own reason (e.g. net::ERR_NAME_NOT_RESOLVED, HTTP 503), so a failure can be diagnosed. */}
    {!!error && <Body dark selectable style={styles.detail}>{error}</Body>}
    {error && onRetry && <Action tone="mint" icon="refresh" onPress={onRetry}>Try again</Action>}
  </View>;
}
const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: palette.midnight, justifyContent: 'center', alignItems: 'center', padding: 30, gap: 18 },
  detail: { textAlign: 'center', fontSize: 12, lineHeight: 16, opacity: .6 },
});
