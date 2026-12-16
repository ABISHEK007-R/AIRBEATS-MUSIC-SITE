export const BASE_RADII = {
  xs: 2,
  control: 4,
  tile: 4,
  card: 6,
  sheet: 10,
  dock: 0,
};

const SHARED_EDITORIAL_TOKENS = {
  glassFill: '#1D1B19',
  glassFillElevated: '#25221F',
  glassFillPressed: '#302C28',
  glassFillDock: '#171513',
  glassSpecularTop: 'rgba(244, 239, 230, 0.09)',
  glassSpecularEdge: 'rgba(244, 239, 230, 0.07)',
  glassBorder: 'rgba(244, 239, 230, 0.13)',
  glassBorderSubtle: 'rgba(244, 239, 230, 0.065)',
  glassPillBg: '#23201D',
  glassSheetBg: '#191715',
  border: 'rgba(244, 239, 230, 0.13)',
  borderSubtle: 'rgba(244, 239, 230, 0.065)',
  vinylBlack: '#0D0C0B',
  vinylGroove: 'rgba(244, 239, 230, 0.09)',
  syncAccent: '#63B88C',
  syncMuted: 'rgba(99, 184, 140, 0.16)',
  syncBorder: 'rgba(99, 184, 140, 0.44)',
  gold: '#E5A93C',
  favorite: '#DE6B78',
  favoriteMuted: 'rgba(222, 107, 120, 0.18)',
  adminAccent: '#7CA8E6',
  danger: '#E26D5A',
  dangerMuted: 'rgba(226, 109, 90, 0.16)',
  text: '#F4EFE6',
  textMuted: '#B5ADA0',
  textSubtle: '#7E766B',
};

/**
 * OCP Theme Registry: Editorial Vinyl & Warm Slate palettes register cleanly without touching screens.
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
    return (
      this.palettes.get(id) ||
      this.palettes.get('terracotta') ||
      Array.from(this.palettes.values())[0]
    );
  }

  getAll() {
    return Array.from(this.palettes.values());
  }
}

function buildEditorialPalette({
  id,
  name,
  subtitle,
  bg = '#141312',
  bgDeep = '#1D1B19',
  surface = '#1D1B19',
  surfaceSolid = '#25221F',
  surfaceElevated = '#272420',
  surfacePressed = '#312D28',
  primary,
  primaryGlow,
  primaryMuted,
  primaryDark,
  glassOrbPrimary,
  glassOrbSecondary,
  ctaBg,
  ctaText = '#141312',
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
      ...SHARED_EDITORIAL_TOKENS,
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
      glassOrbSecondary: glassOrbSecondary || 'rgba(244, 239, 230, 0.04)',
      borderActive,
      ctaBg,
      ctaText,
    },
  };
}

export const themeRegistry = new ThemePaletteRegistry()
  .register(
    buildEditorialPalette({
      id: 'adaptive',
      name: 'Adaptive Press',
      subtitle: 'Adapts warm slate accent to your region',
      primary: '#E07A3F',
      primaryGlow: '#E07A3F',
      primaryMuted: 'rgba(224, 122, 63, 0.16)',
      primaryDark: '#B85D2A',
      glassOrbPrimary: 'rgba(224, 122, 63, 0.10)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(224, 122, 63, 0.62)',
      ctaBg: '#E07A3F',
    })
  )
  .register(
    buildEditorialPalette({
      id: 'terracotta',
      name: 'Warm Terracotta',
      subtitle: 'Editorial vinyl & terracotta slate',
      primary: '#E07A3F',
      primaryGlow: '#E8925F',
      primaryMuted: 'rgba(224, 122, 63, 0.17)',
      primaryDark: '#B85D2A',
      glassOrbPrimary: 'rgba(224, 122, 63, 0.11)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(224, 122, 63, 0.62)',
      ctaBg: '#E07A3F',
    })
  )
  .register(
    buildEditorialPalette({
      id: 'ochre',
      name: 'Burnished Brass',
      subtitle: 'Analog needle gold on charcoal slate',
      primary: '#D99B38',
      primaryGlow: '#E5B45C',
      primaryMuted: 'rgba(217, 155, 56, 0.17)',
      primaryDark: '#B07B23',
      glassOrbPrimary: 'rgba(217, 155, 56, 0.10)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(217, 155, 56, 0.60)',
      ctaBg: '#D99B38',
    })
  )
  .register(
    buildEditorialPalette({
      id: 'emerald',
      name: 'Liner Sage',
      subtitle: 'Muted studio moss on warm slate',
      primary: '#63B88C',
      primaryGlow: '#7FCF9F',
      primaryMuted: 'rgba(99, 184, 140, 0.17)',
      primaryDark: '#47946C',
      glassOrbPrimary: 'rgba(99, 184, 140, 0.10)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(99, 184, 140, 0.58)',
      ctaBg: '#63B88C',
    })
  )
  .register(
    buildEditorialPalette({
      id: 'ocean',
      name: 'Sleeve Cobalt',
      subtitle: 'Classic jazz pressing slate blue',
      primary: '#6D9EEB',
      primaryGlow: '#8FB6F2',
      primaryMuted: 'rgba(109, 158, 235, 0.17)',
      primaryDark: '#4B7CC9',
      glassOrbPrimary: 'rgba(109, 158, 235, 0.10)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(109, 158, 235, 0.58)',
      ctaBg: '#6D9EEB',
    })
  )
  .register(
    buildEditorialPalette({
      id: 'rose',
      name: 'Velvet Crimson',
      subtitle: 'Warm sleeve claret on charcoal',
      primary: '#DE6B78',
      primaryGlow: '#E98B96',
      primaryMuted: 'rgba(222, 107, 120, 0.17)',
      primaryDark: '#BA4D5A',
      glassOrbPrimary: 'rgba(222, 107, 120, 0.10)',
      glassOrbSecondary: 'rgba(244, 239, 230, 0.035)',
      borderActive: 'rgba(222, 107, 120, 0.58)',
      ctaBg: '#DE6B78',
    })
  );

const ADAPTIVE_STATE_TO_THEME = {
  hindi: 'terracotta',
  marathi: 'terracotta',
  punjabi: 'ochre',
  malayalam: 'emerald',
  telugu: 'ocean',
  kannada: 'ochre',
  bengali: 'rose',
  tamil: 'terracotta',
  english: 'terracotta',
  japanese: 'ochre',
  korean: 'rose',
  french: 'ocean',
  german: 'emerald',
  spanish: 'terracotta',
  portuguese: 'emerald',
};

export function resolveAdaptivePaletteId(location) {
  const lang = String(location?.primaryLanguage || '').toLowerCase();
  return ADAPTIVE_STATE_TO_THEME[lang] || 'terracotta';
}
