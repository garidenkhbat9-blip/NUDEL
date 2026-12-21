import type { TextStyle } from 'react-native';
import { type } from '@/theme/tokens';

// Space Grotesk has no Mongolian Ө/Ү, so words use Golos Text. Digits keep Space Grotesk.
// A custom font names its weight in the family: no fontWeight, or Android falls back.
export const mongolian = {
  regular: { fontFamily: type.textRegular, letterSpacing: 0 },
  medium: { fontFamily: type.textMedium, letterSpacing: 0 },
  semibold: { fontFamily: type.textSemibold, letterSpacing: 0 },
  bold: { fontFamily: type.textBold, letterSpacing: 0 },
} satisfies Record<string, TextStyle>;
