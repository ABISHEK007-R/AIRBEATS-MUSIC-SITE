import { Platform } from 'react-native';
import { BASE_RADII, themeRegistry } from './themePresets';

export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export const SERIF_FONT = Platform.OS === 'ios' ? 'Georgia' : 'serif';

export const COLORS = themeRegistry.get('terracotta').colors;

export const RADII = BASE_RADII;

export const SPACING = {
  screenX: 14,
  sectionGap: 18,
  cardPad: 12,
  rowGap: 6,
  btnGap: 6,
  btnGapTight: 5,
};

export const GLASS_SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.34,
    shadowRadius: 12,
    elevation: 5,
  },
  dock: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 16,
    elevation: 10,
  },
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.36,
    shadowRadius: 14,
    elevation: 8,
  },
  glow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
  },
};
