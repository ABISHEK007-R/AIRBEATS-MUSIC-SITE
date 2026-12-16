const SCRIPT_LANGUAGE_PATTERNS = [
  { lang: 'tamil', re: /[\u0B80-\u0BFF]/ },
  { lang: 'hindi', re: /[\u0900-\u097F]/ },
  { lang: 'telugu', re: /[\u0C00-\u0C7F]/ },
  { lang: 'kannada', re: /[\u0C80-\u0CFF]/ },
  { lang: 'malayalam', re: /[\u0D00-\u0D7F]/ },
  { lang: 'bengali', re: /[\u0980-\u09FF]/ },
  { lang: 'korean', re: /[\uAC00-\uD7AF]/ },
  { lang: 'japanese', re: /[\u3040-\u30FF]/ },
];

const KEYWORD_LANGUAGE_PATTERNS = [
  { lang: 'tamil', re: /\b(tamil|kollywood)\b/i },
  { lang: 'telugu', re: /\b(telugu|tollywood)\b/i },
  { lang: 'hindi', re: /\b(hindi|bollywood)\b/i },
  { lang: 'marathi', re: /\b(marathi)\b/i },
  { lang: 'punjabi', re: /\b(punjabi|bhangra)\b/i },
  { lang: 'malayalam', re: /\b(malayalam|mollywood)\b/i },
  { lang: 'kannada', re: /\b(kannada|sandalwood)\b/i },
  { lang: 'bengali', re: /\b(bengali|bangla)\b/i },
  { lang: 'korean', re: /\b(korean|k-pop|kpop)\b/i },
  { lang: 'japanese', re: /\b(japanese|j-pop|jpop|anime)\b/i },
  { lang: 'french', re: /\b(french|chanson)\b/i },
  { lang: 'german', re: /\b(german|deutsch)\b/i },
  { lang: 'portuguese', re: /\b(portuguese|brazilian|samba|bossa)\b/i },
  { lang: 'spanish', re: /\b(spanish|latin|reggaeton)\b/i },
  { lang: 'english', re: /\b(english|american|british|synthwave|indie pop|deep house)\b/i },
];

const MOOD_KEYWORDS = [
  { mood: 'Romantic', re: /\b(love|heart|romantic|kadhal|ishq|pyaar|dil|ballad|soul)\b/i },
  { mood: 'Energetic', re: /\b(party|dance|club|bass|rock|trap|hip\s*hop|pop|kuthu|anthem|workout|edm)\b/i },
  { mood: 'Chill', re: /\b(chill|ambient|lounge|acoustic|unplugged|bossa|soft|morning|evening|night)\b/i },
  { mood: 'Melancholy', re: /\b(sad|lonely|rain|pain|tears|broken|miss|blues|melancholy)\b/i },
  { mood: 'Electronic', re: /\b(electronic|techno|house|synth|synthwave|trance|electro)\b/i },
];

export function detectTrackLanguage(track) {
  if (!track || typeof track !== 'object') return 'unknown';

  const explicit = String(track.language || '').trim().toLowerCase();
  if (explicit && explicit !== 'unknown') {
    return explicit;
  }

  const combined = `${track.title || ''} ${track.albumName || ''} ${track.genre || ''} ${track.artistName || ''}`;
  for (const { lang, re } of SCRIPT_LANGUAGE_PATTERNS) {
    if (re.test(combined)) return lang;
  }
  for (const { lang, re } of KEYWORD_LANGUAGE_PATTERNS) {
    if (re.test(combined)) return lang;
  }

  if (track.externalSource === 'INTERNAL' || track.externalSource === 'AUDIUS') {
    return 'english';
  }
  return 'unknown';
}

export function inferTrackMood(track) {
  if (!track || typeof track !== 'object') return 'Balanced';
  if (typeof track.mood === 'string' && track.mood.trim()) {
    return track.mood.trim();
  }
  const combined = `${track.genre || ''} ${track.title || ''} ${track.albumName || ''}`;
  for (const { mood, re } of MOOD_KEYWORDS) {
    if (re.test(combined)) return mood;
  }
  return 'Balanced';
}

const LANGUAGE_AND_VERSION_SUFFIXES =
  /\b(tamil|telugu|hindi|malayalam|kannada|punjabi|bengali|marathi|english|korean|japanese|spanish|french|portuguese|version|part\s*\d+|pt\s*\d+|vol\s*\d+|theme|bgm|ost|soundtrack|reprise|unplugged|acoustic|male|female|duet|live|radio\s*edit|slowed|reverb|lofi|lo-fi|remix|mashup|instrumental|karaoke|cover)\b/gi;

export function normalizeTitleForComparison(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+[-|:]\s+.*$/g, ' ')
    .replace(/\b(feat|ft)\.?\s+.*$/gi, ' ')
    .replace(/\bfrom\s+["']?[^"']+["']?/gi, ' ')
    .replace(LANGUAGE_AND_VERSION_SUFFIXES, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTitleTokens(norm) {
  return String(norm || '')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

/**
 * Returns true if candidateTitle appears to be the same song, another language dub,
 * or a theme/part/version variant of referenceTitle or any excluded title.
 */
export function areTitlesDuplicateOrVariant(candidateTitle, referenceTitle, extraExcluded = []) {
  const candNorm = normalizeTitleForComparison(candidateTitle);
  if (!candNorm) return false;

  const refs = [referenceTitle, ...(Array.isArray(extraExcluded) ? extraExcluded : [])]
    .map((t) => normalizeTitleForComparison(t))
    .filter(Boolean);

  for (const refNorm of refs) {
    if (candNorm === refNorm) return true;

    const shorter = candNorm.length <= refNorm.length ? candNorm : refNorm;
    const longer = candNorm.length <= refNorm.length ? refNorm : candNorm;
    if (shorter.length >= 4) {
      const paddedLonger = ` ${longer} `;
      if (paddedLonger.includes(` ${shorter} `)) {
        return true;
      }
    }

    const candTokens = getTitleTokens(candNorm);
    const refTokens = getTitleTokens(refNorm);
    if (candTokens.length > 0 && refTokens.length > 0) {
      const refSet = new Set(refTokens);
      const shared = candTokens.filter((w) => refSet.has(w)).length;
      const minLen = Math.min(candTokens.length, refTokens.length);
      if (minLen >= 1 && shared === minLen && (candTokens.length === 1 || minLen >= 2 || shared / Math.max(candTokens.length, refTokens.length) >= 0.6)) {
        return true;
      }
      if (minLen >= 2 && shared / minLen >= 0.75) {
        return true;
      }
    }
  }
  return false;
}

export function languagesStrictlyMatch(sourceTrack, candidateTrack) {
  const sourceLang = detectTrackLanguage(sourceTrack);
  const candLang = detectTrackLanguage(candidateTrack);

  if (sourceLang === 'unknown' || candLang === 'unknown') {
    if (sourceLang !== 'unknown' || candLang !== 'unknown') {
      return false;
    }
    // Both unknown: only allow if same primary artist so unrelated tracks never mix
    const sArtist = String(sourceTrack?.artistName || '').split(/[,&]/)[0].trim().toLowerCase();
    const cArtist = String(candidateTrack?.artistName || '').split(/[,&]/)[0].trim().toLowerCase();
    return Boolean(sArtist && sArtist !== 'unknown artist' && cArtist.includes(sArtist));
  }
  return sourceLang === candLang;
}

export function trackMatchesAllowedLanguages(track, allowedLanguages = []) {
  if (!track || !Array.isArray(allowedLanguages) || allowedLanguages.length === 0) {
    return true;
  }
  const normalizedAllowed = allowedLanguages.map((l) => String(l || '').trim().toLowerCase()).filter(Boolean);
  if (normalizedAllowed.length === 0) return true;
  const detected = detectTrackLanguage(track);
  if (detected && detected !== 'unknown') {
    return normalizedAllowed.includes(detected);
  }
  return false;
}

/**
 * Computes deterministic genre purity match for genre playlists so Sad, Party, Workout,
 * Vibe, or Chill tracks never leak into unrelated playlists (e.g. Sad/Vibe inside Love Songs).
 */
export function evaluateGenrePurity(track, spec) {
  if (!track || !spec) return { allowed: false, score: 0 };
  const haystack = `${track.title || ''} ${track.albumName || ''} ${track.genre || ''}`.toLowerCase();
  const mood = inferTrackMood(track);

  if (spec.excludeRe && spec.excludeRe.test(haystack)) {
    return { allowed: false, score: 0 };
  }
  if (Array.isArray(spec.forbiddenMoods) && spec.forbiddenMoods.includes(mood)) {
    return { allowed: false, score: 0 };
  }

  let purityScore = 0;
  if (spec.positiveRe && spec.positiveRe.test(haystack)) {
    purityScore += 120;
  }
  if (Array.isArray(spec.preferredMoods) && spec.preferredMoods.includes(mood)) {
    purityScore += 70;
  }
  if (
    track._sourceQuery &&
    Array.isArray(spec.queryTerms) &&
    spec.queryTerms.some((term) => String(track._sourceQuery).toLowerCase().includes(term))
  ) {
    purityScore += 35;
  }
  if (
    String(track.genre || '').toLowerCase() === String(spec.title || '').toLowerCase()
  ) {
    purityScore += 100;
  }

  if (spec.requireExplicitSignal && purityScore < 70) {
    return { allowed: false, score: 0 };
  }
  return { allowed: purityScore > 0 || Boolean(track._sourceQuery), score: purityScore };
}

