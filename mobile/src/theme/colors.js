import { Platform } from 'react-native';
import { BASE_RADII, themeRegistry } from './themePresets';

export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export const COLORS = themeRegistry.get('ocean').colors;

export const RADII = BASE_RADII;

export const SPACING = {
  screenX: 18,
  sectionGap: 24,
  cardPad: 16,
  rowGap: 10,
  btnGap: 12,
  btnGapTight: 10,
};

export const GLASS_SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 6,
  },
  dock: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 12,
  },
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 10,
  },
  glow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 8,
  },
};
