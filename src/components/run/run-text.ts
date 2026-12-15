import { Platform, type TextStyle } from 'react-native';

// Space Grotesk has no Cyrillic glyphs. Falling back from it loses the weight,
// so Mongolian text names the system font directly. Digits keep Space Grotesk.
const fontFamily = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, sans-serif' });

export const mongolian = {
  regular: { fontFamily, fontWeight: '400', letterSpacing: 0 },
  medium: { fontFamily, fontWeight: '500', letterSpacing: 0 },
  bold: { fontFamily, fontWeight: '700', letterSpacing: 0 },
} satisfies Record<string, TextStyle>;
