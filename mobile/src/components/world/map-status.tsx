import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/stride';
import { Icon } from '@/components/ui/icon';
import { stride, type } from '@/theme/tokens';

export function MapStatus({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return <View style={styles.overlay} accessibilityLiveRegion="polite">
    {error ? <Icon name="world" size={34} color={stride.blue} /> : <ActivityIndicator size="small" color={stride.blue} />}
    <Text style={styles.title}>{error ? 'Газрын зураг нээгдсэнгүй' : 'Газрын зургийг нээж байна'}</Text>
    {!!error && <Text style={styles.body}>Интернэт холболтоо шалгаад дахин оролдоно уу.</Text>}
    {/* The WebView's own reason (e.g. net::ERR_NAME_NOT_RESOLVED, HTTP 503), so a failure can be diagnosed. */}
    {!!error && <Text selectable style={styles.detail}>{error}</Text>}
    {!!error && onRetry && <Button label="Дахин оролдох" icon="refresh" onPress={onRetry} />}
  </View>;
}
const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: stride.track, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  title: { fontFamily: type.textBold, fontSize: 15, lineHeight: 20, color: stride.ink, textAlign: 'center' },
  body: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 19, color: stride.muted, textAlign: 'center' },
  detail: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 16, color: stride.faint, textAlign: 'center' },
});
