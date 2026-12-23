import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useFonts, SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold, GolosText_700Bold } from '@expo-google-fonts/golos-text';
import * as SplashScreen from 'expo-splash-screen';
import AppTabs from '@/components/app-tabs';
import { stride } from '@/theme/tokens';
import '@/location/background-location-task';
import { startProgress } from '@/progress/store';
import { startCloudSync } from '@/sync/activity-sync';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold,
    GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold, GolosText_700Bold,
    Oswald_700Bold: require('../../assets/fonts/Oswald_700Bold.ttf'),
    Lexend_700Bold: require('../../assets/fonts/Lexend_700Bold.ttf'),
  });
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => {}); }, [loaded, error]);
  // Runs are recorded only in the mobile app, so the web build never signs in.
  useEffect(() => { if (Platform.OS !== 'web') startCloudSync(); }, []);
  useEffect(() => { startProgress(); }, []);
  // Web can render readable fallback text while fonts load, including during SSR.
  // Native keeps its splash until fonts settle to avoid a layout flash.
  if (!loaded && !error && Platform.OS !== 'web') return null;
  return <View style={styles.canvas}><View style={styles.app}><AppTabs /></View></View>;
}
const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: stride.track },
  app: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center', overflow: 'hidden', backgroundColor: stride.canvas },
});
