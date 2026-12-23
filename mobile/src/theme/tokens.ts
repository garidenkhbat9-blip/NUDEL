import { Appearance, Platform, type ViewStyle } from 'react-native';

/** NUDEL: calm surfaces, expressive type, a playful world. */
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
  /** Stitch загвар: том гарчиг (Ө/Ү-тэй) ба зөвхөн тоо, латин тэмдэгт. */
  display: 'Oswald_700Bold', metric: 'Lexend_700Bold',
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

/* ---------------------------------------------------------------------------
 * Нэмэлт давхарга. Дээрх утгуудыг өөрчлөхгүй — бусад дэлгэц тэдгээрээс хамаарна.
 * ------------------------------------------------------------------------- */

/**
 * Гүн: гурван шат. Premium мэдрэмжийн гол хэмжээс, glassmorphism-гүйгээр.
 * iOS сүүдэр + Android elevation хоёуланг нь өгнө.
 */
export const elevation: Record<'low' | 'mid' | 'high', ViewStyle> = {
  low: { shadowColor: palette.midnight, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  mid: { shadowColor: palette.midnight, shadowOpacity: 0.1, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  high: { shadowColor: palette.midnight, shadowOpacity: 0.16, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
};

/** Гадаргын утга учир. Шинэ өнгө биш — palette-ийн нэрлэсэн хэрэглээ. */
export const surface = {
  page: palette.pearl,
  card: palette.white,
  inset: palette.mist,
  hero: palette.midnight,
  heroInset: palette.nightSurface,
  line: palette.line,
} as const;

/** Дарах, идэвхгүй болох үеийн нэгдсэн төлөв. */
export const interaction = {
  pressOpacity: 0.88,
  pressScale: 0.98,
  disabledOpacity: 0.55,
} as const;

/** Тооны хэмжээсүүд. Бүгд tabular-nums-тай хослон хэрэглэгдэнэ. */
export const metric = {
  hero: { fontSize: 56, lineHeight: 62, letterSpacing: -2.4 },
  large: { fontSize: 32, lineHeight: 38, letterSpacing: -1 },
  small: { fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
} as const;

/** Stitch загварын өнгө (2026-12-23). Нүүр, Эрэмбэ, Гүйлт, Дүр, Профайл дэлгэц эндээс авна. */
const day = {
  canvas: '#F8FAFC', card: '#FFFFFF', ink: '#121417', muted: '#475569', faint: '#64748B',
  line: '#E2E8F0', track: '#EDF2F7', wash: '#F1F5F9', idle: '#CBD5E1',
  blue: '#0066FF', blueDeep: '#0050CB', blueWash: '#E5EFFF', halo: '#B3D1FF',
  mint: '#00E599', green: '#006C46', greenWash: '#D1FAE5', danger: '#B3261E', dangerWash: '#FDECEA',
  /** Цэнхэр гадаргын дээрх текст, тэмдэг; цагаан товчны бичиг. Хоёр горимд ижил. */
  onBlue: '#FFFFFF', onWhite: '#0050CB',
};
const night: typeof day = {
  canvas: palette.midnight, card: palette.nightSurface, ink: palette.pearl, muted: palette.nightMuted, faint: '#8E9BAB',
  line: palette.nightLine, track: '#22303F', wash: palette.midnight, idle: '#46566A',
  blue: '#0066FF', blueDeep: '#8CB8FF', blueWash: '#17305A', halo: '#2B5FA8',
  mint: '#00E599', green: '#5FE0B0', greenWash: '#0F3B2E', danger: '#FFB4AB', dangerWash: '#43201D',
  onBlue: '#FFFFFF', onWhite: '#0050CB',
};
/** Утасны горимыг апп нээгдэхэд нэг уншина: горимоо сольсон бол апп-аа дахин нээхэд солигдоно. */
export const isDark = Platform.OS !== 'web' && Appearance.getColorScheme() === 'dark';
export const stride = isDark ? night : day;
