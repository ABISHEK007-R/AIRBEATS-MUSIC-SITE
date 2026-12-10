export const BASE_RADII = {
  xs: 6,
  tile: 12,
  card: 16,
  sheet: 22,
  island: 18,
  pill: 999,
};

const SHARED_DARK_SURFACES = {
  floatingIslandBg: 'rgba(15, 20, 28, 0.96)',
  acrylicSpecularTop: 'rgba(255, 255, 255, 0.08)',
  border: 'rgba(255, 255, 255, 0.09)',
  borderSubtle: 'rgba(255, 255, 255, 0.05)',
  syncAccent: '#22C58B',
  syncMuted: 'rgba(34, 197, 139, 0.14)',
  syncBorder: 'rgba(34, 197, 139, 0.42)',
  gold: '#F5B041',
  favorite: '#FF4D79',
  favoriteMuted: 'rgba(255, 77, 121, 0.15)',
  adminAccent: '#38BDF8',
  danger: '#F25C69',
  dangerMuted: 'rgba(242, 92, 105, 0.15)',
  text: '#F3F6FB',
  textMuted: '#99A5B8',
  textSubtle: '#68748A',
};

/**
 * OCP Theme Registry: New color themes register cleanly without touching UI screen logic.
 */
class ThemePaletteRegistry {
  constructor() {
    this.palettes = new Map();
  }

  register(preset) {
    if (!preset?.id || !preset?.colors) return this;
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

function buildPalette({
  id,
  name,
  tagline,
  swatch,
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
  ctaBg,
  ctaText,
  borderActive,
}) {
  return {
    id,
    name,
    tagline,
    swatch,
    colors: {
      ...SHARED_DARK_SURFACES,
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
      borderActive,
      acrylicInnerGlow: primaryMuted,
      ctaBg,
      ctaText,
      auraBlue: 'transparent',
      auraCyan: 'transparent',
      auraViolet: 'transparent',
      auraRose: 'transparent',
    },
  };
}

export const themeRegistry = new ThemePaletteRegistry()
  .register(
    buildPalette({
      id: 'adaptive',
      name: 'Adaptive',
      tagline: 'Shifts smoothly with active vibe & state',
      swatch: '#5B9BFF',
      bg: '#0C1017',
      bgDeep: '#111620',
      surface: '#161C28',
      surfaceSolid: '#161C28',
      surfaceElevated: '#1D2534',
      surfacePressed: '#263044',
      primary: '#4E8EFF',
      primaryGlow: '#7EB2FF',
      primaryMuted: 'rgba(78, 142, 255, 0.16)',
      primaryDark: '#3674E0',
      borderActive: 'rgba(126, 178, 255, 0.5)',
      ctaBg: '#4E8EFF',
      ctaText: '#08101C',
    })
  )
  .register(
    buildPalette({
      id: 'ocean',
      name: 'Ocean Slate',
      tagline: 'Calm midnight navy & crisp azure',
      swatch: '#4E8EFF',
      bg: '#0C1017',
      bgDeep: '#111620',
      surface: '#161C28',
      surfaceSolid: '#161C28',
      surfaceElevated: '#1D2534',
      surfacePressed: '#263044',
      primary: '#4E8EFF',
      primaryGlow: '#7EB2FF',
      primaryMuted: 'rgba(78, 142, 255, 0.16)',
      primaryDark: '#3674E0',
      borderActive: 'rgba(126, 178, 255, 0.5)',
      ctaBg: '#4E8EFF',
      ctaText: '#08101C',
    })
  )
  .register(
    buildPalette({
      id: 'emerald',
      name: 'Emerald Mint',
      tagline: 'Fresh studio charcoal & mint glow',
      swatch: '#1ED788',
      bg: '#0B110F',
      bgDeep: '#101815',
      surface: '#141F1B',
      surfaceSolid: '#141F1B',
      surfaceElevated: '#1B2923',
      surfacePressed: '#23352D',
      primary: '#1ED788',
      primaryGlow: '#62EBB0',
      primaryMuted: 'rgba(30, 215, 136, 0.16)',
      primaryDark: '#16B570',
      borderActive: 'rgba(98, 235, 176, 0.48)',
      ctaBg: '#1ED788',
      ctaText: '#06140E',
    })
  )
  .register(
    buildPalette({
      id: 'sunset',
      name: 'Warm Sunset',
      tagline: 'Cozy dark espresso & sunset coral',
      swatch: '#FF7B47',
      bg: '#110E0C',
      bgDeep: '#171210',
      surface: '#1E1815',
      surfaceSolid: '#1E1815',
      surfaceElevated: '#28201C',
      surfacePressed: '#342923',
      primary: '#FF7B47',
      primaryGlow: '#FFA27A',
      primaryMuted: 'rgba(255, 123, 71, 0.16)',
      primaryDark: '#DE5E2D',
      borderActive: 'rgba(255, 162, 122, 0.5)',
      ctaBg: '#FF7B47',
      ctaText: '#140804',
    })
  )
  .register(
    buildPalette({
      id: 'violet',
      name: 'Midnight Violet',
      tagline: 'Velvet dark indigo & soft lavender',
      swatch: '#9A7BFF',
      bg: '#0E0C16',
      bgDeep: '#13111F',
      surface: '#191628',
      surfaceSolid: '#191628',
      surfaceElevated: '#221E35',
      surfacePressed: '#2B2642',
      primary: '#9A7BFF',
      primaryGlow: '#BCAAFF',
      primaryMuted: 'rgba(154, 123, 255, 0.16)',
      primaryDark: '#7C5CE8',
      borderActive: 'rgba(188, 170, 255, 0.5)',
      ctaBg: '#9A7BFF',
      ctaText: '#0C0818',
    })
  )
  .register(
    buildPalette({
      id: 'rose',
      name: 'Rosewood',
      tagline: 'Warm obsidian & soft berry rose',
      swatch: '#F65C82',
      bg: '#120C0F',
      bgDeep: '#181115',
      surface: '#20161B',
      surfaceSolid: '#20161B',
      surfaceElevated: '#2A1D24',
      surfacePressed: '#36252E',
      primary: '#F65C82',
      primaryGlow: '#FF8AA8',
      primaryMuted: 'rgba(246, 92, 130, 0.16)',
      primaryDark: '#D93D64',
      borderActive: 'rgba(255, 138, 168, 0.5)',
      ctaBg: '#F65C82',
      ctaText: '#17060B',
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
