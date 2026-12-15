import { useColorScheme } from '@/hooks/use-color-scheme';

export const game = {
  blue: '#245BE8', blueDeep: '#183D9D', mint: '#54E0CB', lime: '#D4F45C',
  orange: '#FFAD53', orangeEdge: '#B45B21', violet: '#A994F4', ink: '#152A49',
  cream: '#FFF5DF', navy: '#122643', white: '#FFFFFF',
} as const;
export function useGameTheme() {
  const dark = useColorScheme() === 'dark';
  return { dark, background: dark ? '#10233E' : '#EEF3FC', surface: dark ? '#1B3556' : '#FFFFFF',
    text: dark ? '#F3F7FF' : '#152A49', muted: dark ? '#B8CAE2' : '#526784',
    line: dark ? '#365273' : '#CCD9EC', soft: dark ? '#233D60' : '#DDE8FA' };
}
