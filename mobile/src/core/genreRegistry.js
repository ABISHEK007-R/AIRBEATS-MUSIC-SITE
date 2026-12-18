/**
 * OCP Registry for AirBeats Genre Mixes & Strict Queue Genre Resolution.
 * Dependency-free module shared cleanly by catalog, genre playlists, and queue builder.
 */
class GenrePlaylistRegistry {
  constructor() {
    this.specs = [];
  }

  register(spec) {
    if (!spec?.id || !spec?.title) return this;
    this.specs = [...this.specs.filter((s) => s.id !== spec.id), spec];
    return this;
  }

  getAll() {
    return [...this.specs];
  }

  getById(id) {
    if (!id) return null;
    const norm = String(id).trim().toLowerCase();
    return this.specs.find((s) => String(s.id).toLowerCase() === norm) || null;
  }

  getByTitleOrTag(label) {
    if (!label) return null;
    const norm = String(label).trim().toLowerCase();
    if (!norm || isGenericUntaggedGenre(norm)) return null;
    return (
      this.specs.find(
        (s) =>
          s.title.toLowerCase() === norm ||
          s.tag.toLowerCase() === norm ||
          s.id.toLowerCase() === norm
      ) || null
    );
  }
}

export const GENERIC_GENRE_LABEL_RE =
  /^(official(\s+full)?\s+audio|independent|full\s+track|single|(hindi|punjabi|marathi|telugu|malayalam|kannada|bengali|english|japanese|korean|french|german|spanish|portuguese|tamil)\s+(music|single|audio|hits|songs))$/i;

export function isGenericUntaggedGenre(label) {
  const clean = String(label || '').trim();
  if (!clean) return true;
  return GENERIC_GENRE_LABEL_RE.test(clean);
}

export const genrePlaylistRegistry = new GenrePlaylistRegistry()
  .register({
    id: 'genre-love',
    title: 'Love Songs',
    tag: 'ROMANCE',
    accent: '#F45B7A',
    icon: 'heart',
    subtitle: 'Pure romantic melodies & love duets',
    primaryMood: 'Romantic',
    preferredMoods: ['Romantic'],
    forbiddenMoods: ['Melancholy', 'Energetic'],
    keywords: ['love', 'romantic', 'ishq', 'pyaar', 'prema', 'heart', 'forever', 'melody'],
    positiveRe:
      /\b(love|romantic|romance|ishq|pyaar|pyar|mohabbat|prema|prem|pranayam|valentine|heart|dil|duet|melody|soulmate)\b/i,
    excludeRe:
      /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|pain|breakup|alone|cry|miss\s*you|party|club|dj|remix|mashup|item|bhangra|gym|workout|beast|power|motivational|vibe|phonk|trap|edm|lofi|lo-fi|tamil|kollywood)\b/i,
    queryTerms: ['love', 'romantic', 'melody', 'valentine', 'duet'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} romantic love songs`,
      `${langProfile.displayLanguage} pure melody love duets`,
      `${langProfile.displayLanguage} evergreen romantic hits`,
      `${langProfile.displayLanguage} valentine love melodies`,
      `${langProfile.displayLanguage} soft romantic hits`,
      `${langProfile.displayLanguage} couple love songs`,
    ],
    audiusQuery: 'romantic love duet',
  })
  .register({
    id: 'genre-vibe',
    title: 'Vibe Songs',
    tag: 'GROOVE',
    accent: '#4E8EFF',
    icon: 'sparkles',
    subtitle: 'Smooth rhythms & effortless feel-good flow',
    primaryMood: 'Chill',
    preferredMoods: ['Chill', 'Balanced'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['vibe', 'groove', 'drive', 'night', 'feel', 'flow'],
    positiveRe: /\b(vibe|groove|drive|midnight|night|cruise|feel|flow|smooth|breeze|wave)\b/i,
    excludeRe:
      /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|pain|breakup|gym|workout|beast|item\s*song|lullaby|devotional|bhajan|tamil|kollywood)\b/i,
    queryTerms: ['vibe', 'groove', 'drive', 'feel good', 'night'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} vibe songs`,
      `${langProfile.displayLanguage} feel good groove hits`,
      `${langProfile.displayLanguage} night drive songs`,
      `${langProfile.displayLanguage} chill vibe playlist`,
      `${langProfile.displayLanguage} aesthetic mood songs`,
      `${langProfile.displayLanguage} smooth rhythm hits`,
    ],
    audiusQuery: 'chill vibe groove',
  })
  .register({
    id: 'genre-sad',
    title: 'Sad Songs',
    tag: 'SOUL',
    accent: '#7C8CFF',
    icon: 'rainy',
    subtitle: 'Heartbreak ballads & emotional soul',
    primaryMood: 'Melancholy',
    preferredMoods: ['Melancholy'],
    forbiddenMoods: ['Energetic'],
    keywords: ['sad', 'broken', 'tears', 'dard', 'tanhai', 'miss', 'pain', 'alone', 'emotional'],
    positiveRe:
      /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|miss|pain|alone|emotional|breakup|cry|sorrow|farewell)\b/i,
    excludeRe:
      /\b(party|dance|club|dj|item|bhangra|gym|workout|beast|happy|celebration|wedding|sangeet|vibe\s*mix|edm|tamil|kollywood)\b/i,
    queryTerms: ['sad', 'heartbreak', 'breakup', 'emotional', 'dard', 'pain'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} sad heartbreak songs`,
      `${langProfile.displayLanguage} emotional breakup hits`,
      `${langProfile.displayLanguage} soulful sad melodies`,
      `${langProfile.displayLanguage} crying heartbreak songs`,
      `${langProfile.displayLanguage} loneliness emotional songs`,
      `${langProfile.displayLanguage} painful love failure songs`,
    ],
    audiusQuery: 'sad emotional acoustic',
  })
  .register({
    id: 'genre-party',
    title: 'Party & Club',
    tag: 'CLUB',
    accent: '#A855F7',
    icon: 'flame',
    subtitle: 'High-energy dance floor & club anthems',
    primaryMood: 'Energetic',
    preferredMoods: ['Energetic'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['party', 'dance', 'club', 'dj', 'bass', 'bhangra', 'beat'],
    positiveRe: /\b(party|dance|club|dj|bass|bhangra|beat|disco|floor|mass|nach|peppy)\b/i,
    excludeRe:
      /\b(sad|heartbreak|tears|dard|bewafa|breakup|pain|lofi|lo-fi|unplugged|acoustic|sleep|devotional|bhajan|slowed|meditation|romantic\s*slow|tamil|kollywood)\b/i,
    queryTerms: ['party', 'dance', 'club', 'dj', 'peppy', 'mass'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} party dance hits`,
      `${langProfile.displayLanguage} dj club songs`,
      `${langProfile.displayLanguage} peppy mass dance hits`,
      `${langProfile.displayLanguage} new year dance party songs`,
      `${langProfile.displayLanguage} floor banger dance songs`,
      `${langProfile.displayLanguage} celebration dj hits`,
    ],
    audiusQuery: 'party dance club',
  })
  .register({
    id: 'genre-workout',
    title: 'Workout Boost',
    tag: 'ENERGY',
    accent: '#22C58B',
    icon: 'flash',
    subtitle: 'Fast-tempo motivation & stamina builders',
    primaryMood: 'Energetic',
    preferredMoods: ['Energetic'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['workout', 'gym', 'motivation', 'power', 'beast', 'run', 'pump', 'energetic'],
    positiveRe:
      /\b(workout|gym|motivation|motivational|power|beast|run|pump|energetic|training|rise|warrior|anthem|boss)\b/i,
    excludeRe:
      /\b(sad|heartbreak|tears|dard|bewafa|breakup|pain|lofi|lo-fi|slowed|unplugged|lullaby|sleep|acoustic\s*chill|tamil|kollywood)\b/i,
    queryTerms: ['workout', 'gym', 'motivational', 'power', 'high beat', 'energetic'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} workout gym songs`,
      `${langProfile.displayLanguage} energetic motivational hits`,
      `${langProfile.displayLanguage} high beat running songs`,
      `${langProfile.displayLanguage} power anthem gym hits`,
      `${langProfile.displayLanguage} fitness motivation songs`,
      `${langProfile.displayLanguage} adrenaline pump songs`,
    ],
    audiusQuery: 'workout gym energy',
  })
  .register({
    id: 'genre-chill',
    title: 'Chill & Lo-Fi',
    tag: 'LO-FI',
    accent: '#14B8A6',
    icon: 'moon',
    subtitle: 'Unplugged warmth, calm focus & mellow waves',
    primaryMood: 'Chill',
    preferredMoods: ['Chill'],
    forbiddenMoods: ['Energetic', 'Melancholy'],
    keywords: ['chill', 'lofi', 'lo-fi', 'acoustic', 'unplugged', 'ambient', 'calm', 'soft'],
    positiveRe: /\b(chill|lofi|lo-fi|acoustic|unplugged|ambient|calm|soft|soothing|relax|breeze|mellow)\b/i,
    excludeRe:
      /\b(dj|club|party|item|bhangra|gym|workout|beast|heavy|breakup|heartbreak|crying|dard|bewafa|sad\s*breakup|tamil|kollywood)\b/i,
    queryTerms: ['unplugged', 'lofi', 'chill', 'soothing', 'acoustic', 'relaxing'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} acoustic unplugged songs`,
      `${langProfile.displayLanguage} relaxing chill lofi hits`,
      `${langProfile.displayLanguage} soothing soft melodies`,
      `${langProfile.displayLanguage} mellow calm night songs`,
      `${langProfile.displayLanguage} peaceful acoustic hits`,
      `${langProfile.displayLanguage} coffee chill music`,
    ],
    audiusQuery: 'chill ambient lofi',
  })
  .register({
    id: 'genre-indie',
    title: 'Indie & Pop',
    tag: 'INDIE',
    accent: '#F59E0B',
    icon: 'disc',
    subtitle: 'Fresh crossover artists & regional indie charts',
    primaryMood: 'Balanced',
    preferredMoods: ['Balanced', 'Chill'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['indie', 'pop', 'alt', 'electronic', 'synth', 'crossover'],
    positiveRe: /\b(indie|pop|independent|alt|synth|electro|crossover|singer-songwriter|album)\b/i,
    excludeRe:
      /\b(item\s*song|gym|workout|sad\s*breakup|heartbreak|dard|bewafa|devotional|bhajan|tamil|kollywood)\b/i,
    queryTerms: ['indie', 'independent', 'pop', 'synth', 'alt'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} indie pop songs`,
      `${langProfile.displayLanguage} independent artists hits`,
      `${langProfile.displayLanguage} new pop singles`,
      `${langProfile.displayLanguage} indie band songs`,
      `${langProfile.displayLanguage} modern pop crossover hits`,
      `${langProfile.displayLanguage} fresh indie gems`,
    ],
    audiusQuery: 'indie pop electronic',
  });

export function resolveActiveGenreSpec(contextOrTrack) {
  if (!contextOrTrack) return null;
  if (typeof contextOrTrack === 'string') {
    return (
      genrePlaylistRegistry.getById(contextOrTrack) ||
      genrePlaylistRegistry.getByTitleOrTag(contextOrTrack)
    );
  }
  if (contextOrTrack.spec?.id) {
    return genrePlaylistRegistry.getById(contextOrTrack.spec.id) || contextOrTrack.spec;
  }
  const byId =
    genrePlaylistRegistry.getById(contextOrTrack.genreId) ||
    genrePlaylistRegistry.getById(contextOrTrack.id);
  if (byId) return byId;

  const titleCandidate = contextOrTrack.genreTitle || contextOrTrack.title;
  if (!contextOrTrack.externalSource && titleCandidate) {
    const byContextTitle = genrePlaylistRegistry.getByTitleOrTag(titleCandidate);
    if (byContextTitle) return byContextTitle;
  }

  const rawGenre = contextOrTrack.genre;
  if (!isGenericUntaggedGenre(rawGenre)) {
    const byTrackGenre = genrePlaylistRegistry.getByTitleOrTag(rawGenre);
    if (byTrackGenre) return byTrackGenre;
    const all = genrePlaylistRegistry.getAll();
    const matched = all.find(
      (s) => s.positiveRe?.test(rawGenre) && (!s.excludeRe || !s.excludeRe.test(rawGenre))
    );
    if (matched) return matched;
  }

  return null;
}
