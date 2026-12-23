import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─────────────────────────────────────────────────────────────────────────────
// Preset themes — each defines the primary color family + backgrounds.
// Status colors are intentionally shared across all themes since they
// carry semantic meaning (green = booked, red = interested, etc.) and
// changing them with theme would confuse users.
// ─────────────────────────────────────────────────────────────────────────────
export interface ThemePreset {
  id: string;
  name: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  background: string;
  card: string;
  white: string;
  border: string;
  borderLight: string;
  textPrimary: string;
  textSecondary: string;
  textLight: string;
  shadow: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    // Default: crisp white surfaces, one cyan accent. Text is a cool ink, never pure black.
    id: 'cyan',
    name: 'Cyan & White',
    primary: '#0EA5E9',
    primaryDark: '#0EA5E9',
    primaryLight: '#E0F2FE',
    background: '#F5F7FA',
    card: '#FFFFFF',
    white: '#FFFFFF',
    border: '#E5E7EB',
    borderLight: '#F3F4F6',
    textPrimary: '#1A1A2E',
    textSecondary: '#6B7280',
    textLight: '#9CA3AF',
    shadow: '#1A1A2E',
  },
  {
    id: 'dark',
    name: 'Dark',
    primary: '#38BDF8',
    primaryDark: '#0EA5E9',
    primaryLight: '#1E3A5F',
    background: '#0F172A',
    card: '#1E293B',
    white: '#1E293B',
    border: '#334155',
    borderLight: '#1E293B',
    textPrimary: '#F1F5F9',
    textSecondary: '#94A3B8',
    textLight: '#64748B',
    shadow: '#000000',
  },
];

const STORAGE_KEY = 'app_theme_id_v2'; // v2: old colourful presets were removed
const DEFAULT_THEME_ID = 'cyan';

interface ThemeStore {
  activeThemeId: string;
  theme: ThemePreset;
  isLoaded: boolean;
  setTheme: (id: string) => Promise<void>;
  loadTheme: () => Promise<void>;
}

export const useThemeStore = create<ThemeStore>((set) => ({
  activeThemeId: DEFAULT_THEME_ID,
  theme: THEME_PRESETS[0],
  isLoaded: false,

  loadTheme: async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      const found = THEME_PRESETS.find((t) => t.id === saved);
      if (found) {
        set({ activeThemeId: found.id, theme: found, isLoaded: true });
      } else {
        set({ isLoaded: true });
      }
    } catch {
      set({ isLoaded: true });
    }
  },

  setTheme: async (id: string) => {
    const found = THEME_PRESETS.find((t) => t.id === id);
    if (!found) return;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, id);
    } catch {}
    set({ activeThemeId: id, theme: found });
  },
}));

// ─────────────────────────────────────────────────────────────────────────────
// Semantic colors — fixed across all themes (status chips carry meaning)
// ─────────────────────────────────────────────────────────────────────────────
export const semanticColors = {
  error: '#DC2626',
  success: '#059669',
  warning: '#D97706',
  statusNew: '#6B7280',
  statusInterested: '#0EA5E9',
  statusContacted: '#D97706',
  statusNotInterested: '#6B7280',
  statusBooked: '#059669',
  pending: '#B45309',
};
