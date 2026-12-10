import { Platform } from 'react-native';
import { BASE_RADII, themeRegistry } from './themePresets';

export const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export const COLORS = themeRegistry.get('ocean').colors;

export const RADII = BASE_RADII;

export const LIVING_SHADOWS = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 6,
  },
  island: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.34,
    shadowRadius: 16,
    elevation: 12,
  },
  luminous: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 8,
  },
};
