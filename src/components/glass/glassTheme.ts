// Frosted-glass design tokens.
// Primary / cyan comes ONLY from the live app theme (`colors.primary` = #0EA5E9),
// so the accent keeps exactly the intensity the app already uses.
// Everything here is read at render time (functions, not constants) so the
// Dark theme from ThemePicker keeps working.
import { Platform, ViewStyle } from 'react-native';
import { colors } from '../../theme/colors';

export const isDarkTheme = () => colors.id === 'dark';

// true = plain soft grey-white page (#F5F7FA, same as colors.background), no gradient / blobs.
// Set to false to bring the frosted cyan gradient back.
export const PLAIN_BACKGROUND = true;

// ── Premium-neutral look. Each flag is independent; set to false to revert that one change. ──
export const NEUTRAL_SURFACE = true;  // 1. cards: grey border + grey shadow instead of cyan
export const FLAT_CHAT_LIST = true;   // 2. WhatsApp chat list: flat rows + hairline divider
export const INK_ACTIVE = false;      // 3. active chip/tab = dark ink (off: cyan like before)
export const FLAT_TAB_BAR = true;     // 4. bottom bar: flat white with top hairline (no floating pill)
export const TIGHT_RADIUS = true;     // 5. card radius 16 -> 13 (chips/pills stay round)
export const NEUTRAL_AVATAR = false;  // 6. avatars: grey circle + dark initials (off: cyan like before)

export const INK = '#1A1A2E';
/** Fill for the active chip / tab / segment. Dark theme keeps the accent. */
export const activeFill = () => (INK_ACTIVE && !isDarkTheme() ? INK : colors.primary);
/** Card radius, tightened when TIGHT_RADIUS is on. Pill radii (>=100) are untouched. */
export const cardRadius = (r: number) => (TIGHT_RADIUS && r >= 14 && r < 100 ? Math.max(12, r - 3) : r);

// Monospace for phone numbers / counters (reference uses Fira Code).
export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string;

export const glassTokens = () => {
  const dark = isDarkTheme();
  return {
    dark,
    // page gradient (light = soft cyan tints of the app primary)
    gradient: (dark
      ? [colors.background, PLAIN_BACKGROUND ? colors.background : '#111C33', colors.background]
      : PLAIN_BACKGROUND ? ['#F5F7FA', '#F5F7FA', '#F5F7FA'] : ['#F0F9FF', '#FBFDFF', '#EEF8FF']) as [string, string, string],
    // colour the tab-bar strip uses so it blends with the gradient bottom
    dockOuter: dark ? colors.background : PLAIN_BACKGROUND ? '#F5F7FA' : '#EEF8FF',
    surface: dark ? 'rgba(30,41,59,0.72)' : 'rgba(255,255,255,0.86)',
    surfaceSoft: dark ? 'rgba(51,65,85,0.55)' : 'rgba(255,255,255,0.55)',
    chip: dark ? 'rgba(51,65,85,0.75)' : 'rgba(255,255,255,0.75)',
    border: dark ? 'rgba(148,163,184,0.25)' : NEUTRAL_SURFACE ? '#E5E7EB' : 'rgba(14,165,233,0.22)',
    divider: dark ? 'rgba(148,163,184,0.22)' : NEUTRAL_SURFACE ? '#E5E7EB' : 'rgba(14,165,233,0.14)',
    ink: colors.textPrimary,
    body: dark ? '#CBD5E1' : '#475569',   // slate-600
    mute: dark ? '#94A3B8' : '#64748B',   // slate-500
    faint: dark ? '#64748B' : '#94A3B8',  // slate-400
    rose: '#F43F5E',
    emerald: dark ? '#34D399' : '#059669',
    amber: dark ? '#FBBF24' : '#D97706',
    primary: colors.primary,
    primaryDark: dark ? colors.primary : colors.primaryDark,
    blob1: colors.primary,
    blob2: colors.primary,
    blob3: colors.primary,
  };
};

/** Frosted card surface. Android: no elevation (it bleeds through translucent fills). */
export const glassSurface = (radius = 16): ViewStyle => {
  const g = glassTokens();
  const neutral = NEUTRAL_SURFACE && !g.dark;
  const shadowColor = neutral ? '#0F172A' : colors.primary;
  return {
    // Opaque white when neutral: a translucent fill lets the Android elevation shadow show through as a faint inner square.
    backgroundColor: neutral ? '#FFFFFF' : g.surface,
    borderRadius: cardRadius(radius),
    borderWidth: 1,
    borderColor: g.border,
    ...(Platform.OS === 'ios'
      ? { shadowColor, shadowOffset: { width: 0, height: neutral ? 2 : 8 }, shadowOpacity: neutral ? 0.06 : 0.18, shadowRadius: neutral ? 8 : 14 }
      : { elevation: neutral ? 0 : 3, shadowColor }),
  };
};
