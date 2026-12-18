export const BASE_RADII = {
  xs: 2,
  control: 4,
  tile: 4,
  card: 6,
  sheet: 10,
  dock: 0,
};

const SHARED_JEWEL_TOKENS = {
  glassFill: 'rgba(17, 22, 36, 0.84)',
  glassFillElevated: 'rgba(24, 31, 52, 0.92)',
  glassFillPressed: 'rgba(34, 43, 70, 0.96)',
  glassFillDock: 'rgba(9, 12, 20, 0.96)',
  glassSpecularTop: 'rgba(255, 255, 255, 0.24)',
  glassSpecularEdge: 'rgba(196, 214, 255, 0.14)',
  glassBorder: 'rgba(196, 214, 255, 0.16)',
  glassBorderSubtle: 'rgba(196, 214, 255, 0.08)',
  glassPillBg: 'rgba(22, 29, 48, 0.85)',
  glassSheetBg: 'rgba(11, 15, 25, 0.97)',
  border: 'rgba(196, 214, 255, 0.17)',
  borderSubtle: 'rgba(196, 214, 255, 0.08)',
  syncAccent: '#34D399',
  syncMuted: 'rgba(52, 211, 153, 0.16)',
  syncBorder: 'rgba(52, 211, 153, 0.48)',
  gold: '#FBBF24',
  favorite: '#FB7185',
  favoriteMuted: 'rgba(251, 113, 133, 0.18)',
  adminAccent: '#38BDF8',
  danger: '#F87171',
  dangerMuted: 'rgba(248, 113, 113, 0.16)',
  text: '#F6F7FB',
  textMuted: '#A2ACC4',
  textSubtle: '#68738E',
};

/**
 * OCP Theme Registry: Jewel Obsidian palettes register cleanly without modifying UI logic.
 */
class ThemePaletteRegistry {
  constructor() {
    this.palettes = new Map();
  }

  register(preset) {
    if (!preset?.id) return this;
    this.palettes.set(preset.id, preset);
    return this;
  }

  get(id) {
    if (id === 'terracotta' || id === 'sapphire') {
      return this.palettes.get('ocean') || Array.from(this.palettes.values())[0];
    }
    return (
      this.palettes.get(id) ||
      this.palettes.get('ocean') ||
      Array.from(this.palettes.values())[0]
    );
  }

  getAll() {
    return Array.from(this.palettes.values());
  }
}

function buildJewelPalette({
  id,
  name,
  subtitle,
  bg = '#080A10',
  bgDeep = '#0F131F',
  surface = '#111624',
  surfaceSolid = '#171D30',
  surfaceElevated = '#1C2338',
  surfacePressed = '#252E48',
  primary,
  primaryGlow,
  primaryMuted,
  primaryDark,
  glassOrbPrimary,
  glassOrbSecondary,
  ctaBg,
  ctaText = '#06101C',
  borderActive,
}) {
  return {
    id,
    name,
    subtitle,
    tagline: subtitle,
    swatch: primary,
    previewColors: [bg, primary, primaryGlow],
    colors: {
      ...SHARED_JEWEL_TOKENS,
      bg,
      bgDeep,
      surface,
      surfaceSolid,
      surfaceElevated,
      surfacePressed,
      primary,
      primaryGlow,
      primaryMuted,
      primaryDark,
      glassOrbPrimary: glassOrbPrimary || primaryMuted,
      glassOrbSecondary: glassOrbSecondary || 'rgba(56, 189, 248, 0.08)',
      borderActive,
      ctaBg,
      ctaText,
    },
  };
}

export const themeRegistry = new ThemePaletteRegistry()
  .register(
    buildJewelPalette({
      id: 'adaptive',
      name: 'Prism Adaptive',
      subtitle: 'Matches jewel tone to your region',
      primary: '#38BDF8',
      primaryGlow: '#7DD3FC',
      primaryMuted: 'rgba(56, 189, 248, 0.18)',
      primaryDark: '#0284C7',
      glassOrbPrimary: 'rgba(56, 189, 248, 0.22)',
      glassOrbSecondary: 'rgba(167, 139, 250, 0.12)',
      borderActive: 'rgba(125, 211, 252, 0.62)',
      ctaBg: '#7DD3FC',
      ctaText: '#061322',
    })
  )
  .register(
    buildJewelPalette({
      id: 'ocean',
      name: 'Sapphire Facet',
      subtitle: 'Electric sapphire refraction on obsidian',
      primary: '#38BDF8',
      primaryGlow: '#7DD3FC',
      primaryMuted: 'rgba(56, 189, 248, 0.18)',
      primaryDark: '#0284C7',
      glassOrbPrimary: 'rgba(56, 189, 248, 0.24)',
      glassOrbSecondary: 'rgba(52, 211, 153, 0.10)',
      borderActive: 'rgba(125, 211, 252, 0.62)',
      ctaBg: '#7DD3FC',
      ctaText: '#061322',
    })
  )
  .register(
    buildJewelPalette({
      id: 'emerald',
      name: 'Emerald Quartz',
      subtitle: 'Vivid faceted emerald on obsidian',
      primary: '#34D399',
      primaryGlow: '#6EE7B7',
      primaryMuted: 'rgba(52, 211, 153, 0.18)',
      primaryDark: '#059669',
      glassOrbPrimary: 'rgba(52, 211, 153, 0.22)',
      glassOrbSecondary: 'rgba(56, 189, 248, 0.10)',
      borderActive: 'rgba(110, 231, 183, 0.60)',
      ctaBg: '#6EE7B7',
      ctaText: '#041A13',
    })
  )
  .register(
    buildJewelPalette({
      id: 'ochre',
      name: 'Topaz Flare',
      subtitle: 'Gilded amber topaz on midnight charcoal',
      bg: '#0A090E',
      bgDeep: '#13111B',
      surface: '#161421',
      surfaceSolid: '#1D1A2B',
      primary: '#F59E0B',
      primaryGlow: '#FCD34D',
      primaryMuted: 'rgba(245, 158, 11, 0.18)',
      primaryDark: '#D97706',
      glassOrbPrimary: 'rgba(245, 158, 11, 0.20)',
      glassOrbSecondary: 'rgba(251, 113, 133, 0.10)',
      borderActive: 'rgba(252, 211, 77, 0.60)',
      ctaBg: '#FCD34D',
      ctaText: '#1A1103',
    })
  )
  .register(
    buildJewelPalette({
      id: 'violet',
      name: 'Amethyst Halo',
      subtitle: 'Royal ultraviolet crystal on dark slate',
      bg: '#090711',
      bgDeep: '#120E21',
      surface: '#161129',
      surfaceSolid: '#1D1735',
      primary: '#A78BFA',
      primaryGlow: '#C4B5FD',
      primaryMuted: 'rgba(167, 139, 250, 0.19)',
      primaryDark: '#7C3AED',
      glassOrbPrimary: 'rgba(139, 92, 246, 0.24)',
      glassOrbSecondary: 'rgba(56, 189, 248, 0.11)',
      borderActive: 'rgba(196, 181, 253, 0.60)',
      ctaBg: '#C4B5FD',
      ctaText: '#110924',
    })
  )
  .register(
    buildJewelPalette({
      id: 'rose',
      name: 'Ruby Flare',
      subtitle: 'Faceted crimson ruby on obsidian',
      bg: '#0C070B',
      bgDeep: '#170E16',
      surface: '#1D111B',
      surfaceSolid: '#271724',
      primary: '#FB7185',
      primaryGlow: '#FDA4AF',
      primaryMuted: 'rgba(251, 113, 133, 0.18)',
      primaryDark: '#E11D48',
      glassOrbPrimary: 'rgba(244, 63, 94, 0.22)',
      glassOrbSecondary: 'rgba(167, 139, 250, 0.11)',
      borderActive: 'rgba(253, 164, 175, 0.60)',
      ctaBg: '#FDA4AF',
      ctaText: '#1E060C',
    })
  );

const ADAPTIVE_STATE_TO_THEME = {
  hindi: 'ocean',
  marathi: 'ochre',
  punjabi: 'ochre',
  malayalam: 'emerald',
  telugu: 'ocean',
  kannada: 'violet',
  bengali: 'rose',
  tamil: 'ocean',
  english: 'ocean',
  japanese: 'violet',
  korean: 'rose',
  french: 'violet',
  german: 'emerald',
  spanish: 'ochre',
  portuguese: 'emerald',
};

export function resolveAdaptivePaletteId(location) {
  const lang = String(location?.primaryLanguage || '').toLowerCase();
  return ADAPTIVE_STATE_TO_THEME[lang] || 'ocean';
}
