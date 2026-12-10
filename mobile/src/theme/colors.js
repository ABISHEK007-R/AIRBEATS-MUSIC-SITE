import { Platform } from 'react-native';

// Tactile Studio / Monolith Deck Design System
// Brushed matte carbon & dark graphite hardware consoles, Signal Orange & Phosphor Green LEDs, sharp structural bezels.
export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export const COLORS = {
  bg: '#090A0C',
  bgDeep: '#0D0F13',
  surface: '#13151A',
  surfaceSolid: '#13151A',
  surfaceElevated: '#1B1E26',
  surfacePressed: '#242934',
  floatingIslandBg: '#0E1015',
  acrylicSpecularTop: '#2E3442',
  acrylicInnerGlow: 'rgba(255, 85, 0, 0.08)',
  border: '#252933',
  borderSubtle: '#1B1F27',
  borderActive: '#FF5500',
  primary: '#FF5500',
  primaryGlow: '#FF742E',
  primaryMuted: 'rgba(255, 85, 0, 0.14)',
  primaryDark: '#D94400',
  auraBlue: 'transparent',
  auraCyan: 'transparent',
  auraViolet: 'transparent',
  auraRose: 'transparent',
  ctaBg: '#FF5500',
  ctaText: '#090A0C',
  syncAccent: '#00E59B',
  syncMuted: 'rgba(0, 229, 155, 0.12)',
  syncBorder: '#00E59B',
  gold: '#FFB800',
  favorite: '#FF335F',
  favoriteMuted: 'rgba(255, 51, 95, 0.15)',
  adminAccent: '#38BDF8',
  danger: '#FF3B4E',
  dangerMuted: 'rgba(255, 59, 78, 0.15)',
  text: '#F4F5F7',
  textMuted: '#989EAD',
  textSubtle: '#5E6473',
};

export const RADII = {
  xs: 2,
  tile: 4,
  card: 6,
  sheet: 8,
  island: 0,
  pill: 4,
};

export const LIVING_SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  island: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  luminous: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
};
