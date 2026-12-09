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
  { lang: 'punjabi', re: /\b(punjabi|bhangra)\b/i },
  { lang: 'malayalam', re: /\b(malayalam|mollywood)\b/i },
  { lang: 'kannada', re: /\b(kannada|sandalwood)\b/i },
  { lang: 'bengali', re: /\b(bengali|bangla)\b/i },
  { lang: 'korean', re: /\b(korean|k-pop|kpop)\b/i },
  { lang: 'japanese', re: /\b(japanese|j-pop|jpop|anime)\b/i },
  { lang: 'french', re: /\b(french|chanson)\b/i },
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

export function languagesStrictlyMatch(sourceTrack, candidateTrack) {
  const sourceLang = detectTrackLanguage(sourceTrack);
  const candLang = detectTrackLanguage(candidateTrack);

  if (sourceLang === 'unknown' || candLang === 'unknown') {
    return sourceLang === candLang;
  }
  return sourceLang === candLang;
}
