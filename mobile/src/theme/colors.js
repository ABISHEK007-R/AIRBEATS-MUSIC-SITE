import { Platform } from 'react-native';
import { BASE_RADII, themeRegistry } from './themePresets';

export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export const SERIF_FONT = Platform.OS === 'ios' ? 'Georgia' : 'serif';

export const COLORS = themeRegistry.get('ocean').colors;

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
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.36,
    shadowRadius: 16,
    elevation: 6,
  },
  dock: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.44,
    shadowRadius: 20,
    elevation: 12,
  },
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 10,
  },
  glow: {
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 8,
  },
};
