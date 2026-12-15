/** RunUB: calm surfaces, expressive type, a playful world. */
export const palette = {
  ink: '#101A2A', midnight: '#0B1220', pearl: '#F8FAFA', mist: '#EAF5F4',
  mint: '#70E4C4', cyan: '#4CDCF4', violet: '#AA9AF0', coral: '#F6BF9F',
  gold: '#F5CB74', muted: '#596663', line: '#DCE4E2', white: '#FFFFFF',
  nightMuted: '#ACBAC7', nightLine: '#2A3747', nightSurface: '#152234',
  lavender: '#ECE7F7', sage: '#E0EBDF', sand: '#F3EBDD',
  violetInk: '#66528D', greenInk: '#365F50', coralInk: '#92533E',
} as const;

/**
 * Space Grotesk has no Mongolian Ө/Ү: use it for numbers only (`number`).
 * Every word is set in Golos Text (`text*`).
 */
export const type = {
  regular: 'SpaceGrotesk_400Regular', medium: 'SpaceGrotesk_500Medium',
  bold: 'SpaceGrotesk_700Bold', number: 'SpaceGrotesk_700Bold',
  textRegular: 'GolosText_400Regular', textMedium: 'GolosText_500Medium',
  textSemibold: 'GolosText_600SemiBold', textBold: 'GolosText_700Bold',
} as const;

/** A palette colour at the given opacity, e.g. alpha(palette.midnight, 0.88). */
export function alpha(hex: string, opacity: number): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
}

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radii = { sm: 12, md: 20, lg: 28, pill: 999 } as const;
export const motion = { press: 110, reveal: 260, select: 180, distance: 8 } as const;
export const layout = { maxWidth: 620, gutter: 22, dockHeight: 56, touchTarget: 48 } as const;
export const typography = {
  hero: { fontSize: 48, lineHeight: 49, letterSpacing: -2.6 },
  title: { fontSize: 26, lineHeight: 30, letterSpacing: -1 },
  number: { fontSize: 68, lineHeight: 76, letterSpacing: -4 },
} as const;
