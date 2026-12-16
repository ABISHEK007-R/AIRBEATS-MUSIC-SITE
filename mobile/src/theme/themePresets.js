export const BASE_RADII = {
  xs: 6,
  tile: 14,
  card: 20,
  sheet: 26,
  dock: 24,
  pill: 999,
};

const SHARED_GLASS_TOKENS = {
  glassFill: 'rgba(255, 255, 255, 0.065)',
  glassFillElevated: 'rgba(255, 255, 255, 0.105)',
  glassFillPressed: 'rgba(255, 255, 255, 0.15)',
  glassFillDock: 'rgba(13, 18, 30, 0.78)',
  glassSpecularTop: 'rgba(255, 255, 255, 0.24)',
  glassSpecularEdge: 'rgba(255, 255, 255, 0.14)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassBorderSubtle: 'rgba(255, 255, 255, 0.08)',
  glassPillBg: 'rgba(255, 255, 255, 0.09)',
  glassSheetBg: 'rgba(11, 16, 28, 0.92)',
  border: 'rgba(255, 255, 255, 0.14)',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  syncAccent: '#34D399',
  syncMuted: 'rgba(52, 211, 153, 0.16)',
  syncBorder: 'rgba(52, 211, 153, 0.45)',
  gold: '#FBBF24',
  favorite: '#FB7185',
  favoriteMuted: 'rgba(251, 113, 133, 0.18)',
  adminAccent: '#38BDF8',
  danger: '#F87171',
  dangerMuted: 'rgba(248, 113, 113, 0.16)',
  text: '#F8FAFC',
  textMuted: '#A8B5C9',
  textSubtle: '#738299',
};

/**
 * OCP Theme Registry: New Pure Glass palettes register cleanly without touching screen logic.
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
    return this.palettes.get(id) || this.palettes.get('ocean') || Array.from(this.palettes.values())[0];
  }

  getAll() {
    return Array.from(this.palettes.values());
  }
}

function buildGlassPalette({
  id,
  name,
  subtitle,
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
  glassOrbPrimary,
  glassOrbSecondary,
  ctaBg,
  ctaText,
  borderActive,
}) {
  return {
    id,
    name,
    subtitle,
    previewColors: [bg, primary, primaryGlow],
    colors: {
      ...SHARED_GLASS_TOKENS,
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
      glassOrbSecondary: glassOrbSecondary || 'rgba(148, 163, 184, 0.08)',
      borderActive,
      ctaBg,
      ctaText,
    },
  };
}

export const themeRegistry = new ThemePaletteRegistry()
  .register(
    buildGlassPalette({
      id: 'adaptive',
      name: 'Adaptive Glass',
      subtitle: 'Matches your region tint',
      bg: '#060A14',
      bgDeep: 'rgba(13, 20, 36, 0.72)',
      surface: 'rgba(255, 255, 255, 0.065)',
      surfaceSolid: '#11192B',
      surfaceElevated: 'rgba(255, 255, 255, 0.11)',
      surfacePressed: 'rgba(255, 255, 255, 0.16)',
      primary: '#60A5FA',
      primaryGlow: '#93C5FD',
      primaryMuted: 'rgba(96, 165, 250, 0.18)',
      primaryDark: '#3B82F6',
      glassOrbPrimary: 'rgba(59, 130, 246, 0.22)',
      glassOrbSecondary: 'rgba(56, 189, 248, 0.14)',
      borderActive: 'rgba(147, 197, 253, 0.55)',
      ctaBg: '#93C5FD',
      ctaText: '#061121',
    })
  )
  .register(
    buildGlassPalette({
      id: 'ocean',
      name: 'Glacier Frost',
      subtitle: 'Crystal cobalt glass',
      bg: '#060A14',
      bgDeep: 'rgba(12, 20, 36, 0.74)',
      surface: 'rgba(255, 255, 255, 0.065)',
      surfaceSolid: '#101829',
      surfaceElevated: 'rgba(255, 255, 255, 0.11)',
      surfacePressed: 'rgba(255, 255, 255, 0.16)',
      primary: '#56A3FF',
      primaryGlow: '#8EC5FF',
      primaryMuted: 'rgba(86, 163, 255, 0.18)',
      primaryDark: '#357EE8',
      glassOrbPrimary: 'rgba(56, 152, 255, 0.22)',
      glassOrbSecondary: 'rgba(52, 211, 153, 0.12)',
      borderActive: 'rgba(142, 197, 255, 0.55)',
      ctaBg: '#8EC5FF',
      ctaText: '#071222',
    })
  )
  .register(
    buildGlassPalette({
      id: 'emerald',
      name: 'Mint Prism',
      subtitle: 'Seafoam frosted glass',
      bg: '#050E0C',
      bgDeep: 'rgba(11, 24, 20, 0.74)',
      surface: 'rgba(255, 255, 255, 0.065)',
      surfaceSolid: '#0F1F1A',
      surfaceElevated: 'rgba(255, 255, 255, 0.105)',
      surfacePressed: 'rgba(255, 255, 255, 0.15)',
      primary: '#34D399',
      primaryGlow: '#6EE7B7',
      primaryMuted: 'rgba(52, 211, 153, 0.18)',
      primaryDark: '#10B981',
      glassOrbPrimary: 'rgba(16, 185, 129, 0.22)',
      glassOrbSecondary: 'rgba(56, 189, 248, 0.12)',
      borderActive: 'rgba(110, 231, 183, 0.52)',
      ctaBg: '#6EE7B7',
      ctaText: '#041A13',
    })
  )
  .register(
    buildGlassPalette({
      id: 'sunset',
      name: 'Amber Quartz',
      subtitle: 'Warm sunlit glass',
      bg: '#0F0907',
      bgDeep: 'rgba(26, 17, 13, 0.74)',
      surface: 'rgba(255, 255, 255, 0.068)',
      surfaceSolid: '#201612',
      surfaceElevated: 'rgba(255, 255, 255, 0.11)',
      surfacePressed: 'rgba(255, 255, 255, 0.15)',
      primary: '#FB923C',
      primaryGlow: '#FDBA74',
      primaryMuted: 'rgba(251, 146, 60, 0.18)',
      primaryDark: '#EA580C',
      glassOrbPrimary: 'rgba(251, 146, 60, 0.22)',
      glassOrbSecondary: 'rgba(251, 113, 133, 0.13)',
      borderActive: 'rgba(253, 186, 116, 0.55)',
      ctaBg: '#FDBA74',
      ctaText: '#1C0B04',
    })
  )
  .register(
    buildGlassPalette({
      id: 'violet',
      name: 'Amethyst Mist',
      subtitle: 'Translucent iris glass',
      bg: '#0A0714',
      bgDeep: 'rgba(19, 14, 34, 0.74)',
      surface: 'rgba(255, 255, 255, 0.068)',
      surfaceSolid: '#171228',
      surfaceElevated: 'rgba(255, 255, 255, 0.11)',
      surfacePressed: 'rgba(255, 255, 255, 0.155)',
      primary: '#A78BFA',
      primaryGlow: '#C4B5FD',
      primaryMuted: 'rgba(167, 139, 250, 0.18)',
      primaryDark: '#8B5CF6',
      glassOrbPrimary: 'rgba(139, 92, 246, 0.23)',
      glassOrbSecondary: 'rgba(96, 165, 250, 0.13)',
      borderActive: 'rgba(196, 181, 253, 0.55)',
      ctaBg: '#C4B5FD',
      ctaText: '#110924',
    })
  )
  .register(
    buildGlassPalette({
      id: 'rose',
      name: 'Rose Crystal',
      subtitle: 'Soft ruby refraction',
      bg: '#10070B',
      bgDeep: 'rgba(28, 14, 20, 0.74)',
      surface: 'rgba(255, 255, 255, 0.068)',
      surfaceSolid: '#211118',
      surfaceElevated: 'rgba(255, 255, 255, 0.11)',
      surfacePressed: 'rgba(255, 255, 255, 0.155)',
      primary: '#FB7185',
      primaryGlow: '#FDA4AF',
      primaryMuted: 'rgba(251, 113, 133, 0.18)',
      primaryDark: '#F43F5E',
      glassOrbPrimary: 'rgba(244, 63, 94, 0.22)',
      glassOrbSecondary: 'rgba(167, 139, 250, 0.13)',
      borderActive: 'rgba(253, 164, 175, 0.55)',
      ctaBg: '#FDA4AF',
      ctaText: '#1E060C',
    })
  );

const ADAPTIVE_STATE_TO_THEME = {
  tamil: 'sunset',
  malayalam: 'emerald',
  telugu: 'ocean',
  kannada: 'violet',
  punjabi: 'sunset',
  hindi: 'rose',
  marathi: 'sunset',
  bengali: 'ocean',
  english: 'ocean',
  japanese: 'violet',
  korean: 'rose',
  french: 'violet',
  german: 'emerald',
  spanish: 'sunset',
  portuguese: 'emerald',
};

export function resolveAdaptivePaletteId(location) {
  const lang = String(location?.primaryLanguage || '').toLowerCase();
  return ADAPTIVE_STATE_TO_THEME[lang] || 'ocean';
}
