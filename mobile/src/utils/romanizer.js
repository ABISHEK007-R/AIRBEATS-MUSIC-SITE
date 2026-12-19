/**
 * Offline, zero-network Romanized / "-lish" transliteration engine.
 * Preserves exact spoken regional words in Latin script (Tanglish, Tenlish, Hinglish,
 * Manglish, Kanglish, Benglish, Punglish, Marathlish) without translating into English.
 * Designed around an Open-Closed script registry so additional scripts plug in cleanly.
 */

export const ROMAN_SCRIPT_MODES = [
  { id: 'original', label: 'Original', iso: null },
  { id: 'tanglish', label: 'Tanglish', iso: 'ta', scriptName: 'Tamil' },
  { id: 'tenlish', label: 'Tenlish', iso: 'te', scriptName: 'Telugu' },
  { id: 'hinglish', label: 'Hinglish', iso: 'hi', scriptName: 'Hindi' },
  { id: 'manglish', label: 'Manglish', iso: 'ml', scriptName: 'Malayalam' },
  { id: 'kanglish', label: 'Kanglish', iso: 'kn', scriptName: 'Kannada' },
  { id: 'benglish', label: 'Benglish', iso: 'bn', scriptName: 'Bengali' },
  { id: 'punglish', label: 'Punglish', iso: 'pa', scriptName: 'Punjabi' },
];

const ISO_TO_ROMAN_META = {
  ta: { mode: 'tanglish', label: 'Tanglish' },
  te: { mode: 'tenlish', label: 'Tenlish' },
  hi: { mode: 'hinglish', label: 'Hinglish' },
  mr: { mode: 'hinglish', label: 'Marathlish' },
  ml: { mode: 'manglish', label: 'Manglish' },
  kn: { mode: 'kanglish', label: 'Kanglish' },
  bn: { mode: 'benglish', label: 'Benglish' },
  pa: { mode: 'punglish', label: 'Punglish' },
};

const VALID_MODE_IDS = new Set([
  'original',
  'roman',
  'tanglish',
  'tenlish',
  'hinglish',
  'manglish',
  'kanglish',
  'benglish',
  'punglish',
]);

export function normalizeLyricsScriptMode(rawMode) {
  const clean = String(rawMode || '').trim().toLowerCase();
  if (clean === 'english') return 'roman'; // Migrate legacy English pref to Romanized -lish
  if (clean === 'tenglish') return 'tenlish';
  if (VALID_MODE_IDS.has(clean)) return clean;
  return 'original';
}

export function getRomanMetaForIso(iso) {
  return ISO_TO_ROMAN_META[String(iso || '').toLowerCase()] || { mode: 'roman', label: 'Romanized' };
}

export function getRomanLabelForIso(iso) {
  return getRomanMetaForIso(iso).label;
}

const SCRIPT_RANGE_TESTS = [
  { iso: 'ta', re: /[\u0B80-\u0BFF]/ },
  { iso: 'te', re: /[\u0C00-\u0C7F]/ },
  { iso: 'hi', re: /[\u0900-\u097F]/ },
  { iso: 'ml', re: /[\u0D00-\u0D7F]/ },
  { iso: 'kn', re: /[\u0C80-\u0CFF]/ },
  { iso: 'bn', re: /[\u0980-\u09FF]/ },
  { iso: 'pa', re: /[\u0A00-\u0A7F]/ },
];

export function detectIndicScript(text) {
  const str = String(text || '');
  for (const { iso, re } of SCRIPT_RANGE_TESTS) {
    if (re.test(str)) return iso;
  }
  return null;
}

export function hasNonLatinIndicScript(text) {
  return detectIndicScript(text) !== null;
}

/**
 * Shared Indic abugida transliterator helper:
 * Combines consonant + (virama | vowel sign | inherent 'a') smoothly.
 */
function transliterateAbugida(text, { vowels, consonants, matras, virama, signs = {}, special = {}, dropFinalSchwa = false }) {
  let out = '';
  const len = text.length;

  const isConsonant = (ch) => Object.prototype.hasOwnProperty.call(consonants, ch);
  const isWordBreak = (ch) => !ch || /[\s.,!?;:"'()\[\]{}\-—–♪/\\]/.test(ch);

  for (let i = 0; i < len; i += 1) {
    const ch = text[i];

    if (special[ch]) {
      out += special[ch];
      continue;
    }

    if (isConsonant(ch)) {
      const next = text[i + 1];
      const next2 = text[i + 2];

      // Handle Tamil/Indic nukta or conjunct base cleanly
      if (next === virama) {
        out += consonants[ch];
        i += 1;
        continue;
      }
      if (next && Object.prototype.hasOwnProperty.call(matras, next)) {
        out += consonants[ch] + matras[next];
        i += 1;
        continue;
      }
      // Drop bare final schwa in Hindi/Bengali/Punjabi where natural in Hinglish/Benglish
      if (dropFinalSchwa && isWordBreak(next) && out.length > 0 && !isWordBreak(text[i - 1])) {
        out += consonants[ch];
        continue;
      }
      // Handle decomposed Indic nukta + optional vowel sign (Devanagari/Bengali/Gurmukhi)
      const isNukta = next === '\u093C' || next === '\u09BC' || next === '\u0A3C';
      if (isNukta) {
        const nuktaPair = ch + next;
        const baseRom = special[nuktaPair] || consonants[ch];
        if (next2 === virama) {
          out += baseRom;
          i += 2;
          continue;
        }
        if (next2 && Object.prototype.hasOwnProperty.call(matras, next2)) {
          out += baseRom + matras[next2];
          i += 2;
          continue;
        }
        if (dropFinalSchwa && isWordBreak(next2) && out.length > 0 && !isWordBreak(text[i - 1])) {
          out += baseRom;
          i += 1;
          continue;
        }
        out += `${baseRom}a`;
        i += 1;
        continue;
      }
      out += `${consonants[ch]}a`;
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(vowels, ch)) {
      out += vowels[ch];
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(matras, ch)) {
      out += matras[ch];
      continue;
    }
    if (ch === virama) {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(signs, ch)) {
      out += signs[ch];
      continue;
    }

    out += ch;
  }

  return out
    .replace(/\s+/g, ' ')
    .replace(/aa+/g, 'aa')
    .replace(/ii+/g, 'ee')
    .replace(/uu+/g, 'oo')
    .trim();
}

const TAMIL_SPEC = {
  virama: '\u0BCD',
  vowels: {
    'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo',
    'எ': 'e', 'ஏ': 'ae', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au', 'ஃ': 'h',
  },
  consonants: {
    'க': 'k', 'ங': 'ng', 'ச': 'ch', 'ஞ': 'nj', 'ட': 't', 'ண': 'n',
    'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r',
    'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n',
    'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 'sh',
  },
  matras: {
    'ா': 'aa', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo',
    'ெ': 'e', 'ே': 'ae', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au',
  },
  signs: { 'ஂ': 'm', 'ஃ': 'h' },
  special: { 'க்ஷ': 'ksh', 'ஶ்ரீ': 'sri' },
  dropFinalSchwa: false,
};

const TELUGU_SPEC = {
  virama: '\u0C4D',
  vowels: {
    'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ee', 'ఉ': 'u', 'ఊ': 'oo',
    'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'ae', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'oo', 'ఔ': 'au',
  },
  consonants: {
    'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'ng',
    'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'nj',
    'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n',
    'త': 'th', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
    'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm',
    'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l', 'వ': 'v',
    'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h',
  },
  matras: {
    'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo',
    'ృ': 'ru', 'ె': 'e', 'ే': 'ae', 'ై': 'ai', 'ొ': 'o', 'ో': 'oo', 'ౌ': 'au',
  },
  signs: { 'ం': 'm', 'ః': 'h', 'ఁ': 'n' },
  dropFinalSchwa: false,
};

const DEVANAGARI_SPEC = {
  virama: '\u094D',
  vowels: {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
    'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'ae',
  },
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
    'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'nj',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
    'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
  },
  matras: {
    'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
    'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'ae',
  },
  signs: { 'ं': 'n', 'ँ': 'n', 'ः': 'h', '़': '' },
  dropFinalSchwa: true,
};

const MALAYALAM_SPEC = {
  virama: '\u0D4D',
  vowels: {
    'അ': 'a', 'ആ': 'aa', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo',
    'ഋ': 'ru', 'എ': 'e', 'ഏ': 'ae', 'ഐ': 'ai', 'ഒ': 'o', 'ഓ': 'oo', 'ഔ': 'au',
  },
  consonants: {
    'ക': 'k', 'ഖ': 'kh', 'ഗ': 'g', 'ഘ': 'gh', 'ങ': 'ng',
    'ച': 'ch', 'ഛ': 'chh', 'ജ': 'j', 'ഝ': 'jh', 'ഞ': 'nj',
    'ട': 't', 'ഠ': 'th', 'ഡ': 'd', 'ഢ': 'dh', 'ണ': 'n',
    'ത': 'th', 'ഥ': 'th', 'ദ': 'd', 'ധ': 'dh', 'ന': 'n',
    'പ': 'p', 'ഫ': 'ph', 'ബ': 'b', 'ഭ': 'bh', 'മ': 'm',
    'യ': 'y', 'ര': 'r', 'റ': 'r', 'ല': 'l', 'ള': 'l', 'ഴ': 'zh', 'വ': 'v',
    'ശ': 'sh', 'ഷ': 'sh', 'സ': 's', 'ഹ': 'h',
  },
  matras: {
    'ാ': 'aa', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo',
    'ൃ': 'ru', 'െ': 'e', 'േ': 'ae', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'oo', 'ൗ': 'au', 'ൌ': 'au',
  },
  signs: { 'ം': 'm', 'ഃ': 'h' },
  special: { 'ൺ': 'n', 'ൻ': 'n', 'ർ': 'r', 'ൽ': 'l', 'ൾ': 'l', 'ൿ': 'k' },
  dropFinalSchwa: false,
};

const KANNADA_SPEC = {
  virama: '\u0CCD',
  vowels: {
    'ಅ': 'a', 'ಆ': 'aa', 'ಇ': 'i', 'ಈ': 'ee', 'ಉ': 'u', 'ಊ': 'oo',
    'ಋ': 'ru', 'ಎ': 'e', 'ಏ': 'ae', 'ಐ': 'ai', 'ಒ': 'o', 'ಓ': 'oo', 'ಔ': 'au',
  },
  consonants: {
    'ಕ': 'k', 'ಖ': 'kh', 'ಗ': 'g', 'ಘ': 'gh', 'ಙ': 'ng',
    'ಚ': 'ch', 'ಛ': 'chh', 'ಜ': 'j', 'ಝ': 'jh', 'ಞ': 'nj',
    'ಟ': 't', 'ಠ': 'th', 'ಡ': 'd', 'ಢ': 'dh', 'ಣ': 'n',
    'ತ': 'th', 'ಥ': 'th', 'ದ': 'd', 'ಧ': 'dh', 'ನ': 'n',
    'ಪ': 'p', 'ಫ': 'ph', 'ಬ': 'b', 'ಭ': 'bh', 'ಮ': 'm',
    'ಯ': 'y', 'ರ': 'r', 'ಱ': 'r', 'ಲ': 'l', 'ಳ': 'l', 'ವ': 'v',
    'ಶ': 'sh', 'ಷ': 'sh', 'ಸ': 's', 'ಹ': 'h',
  },
  matras: {
    'ಾ': 'aa', 'ಿ': 'i', 'ೀ': 'ee', 'ು': 'u', 'ೂ': 'oo',
    'ೃ': 'ru', 'ೆ': 'e', 'ೇ': 'ae', 'ೈ': 'ai', 'ೊ': 'o', 'ೋ': 'oo', 'ೌ': 'au',
  },
  signs: { 'ಂ': 'm', 'ಃ': 'h' },
  dropFinalSchwa: false,
};

const BENGALI_SPEC = {
  virama: '\u09CD',
  vowels: {
    'অ': 'o', 'আ': 'aa', 'ই': 'i', 'ঈ': 'ee', 'উ': 'u', 'ঊ': 'oo',
    'ঋ': 'ri', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
  },
  consonants: {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
    'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'nj',
    'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
    'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
    'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
    'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
    'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y',
  },
  matras: {
    'া': 'aa', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo',
    'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  },
  signs: { 'ং': 'ng', 'ঁ': 'n', 'ঃ': 'h', '\u09BC': '' },
  special: { '\u09AF\u09BC': 'y', '\u09A1\u09BC': 'r', '\u09A2\u09BC': 'rh' },
  dropFinalSchwa: true,
};

const GURMUKHI_SPEC = {
  virama: '\u0A4D',
  vowels: {
    'ਅ': 'a', 'ਆ': 'aa', 'ਇ': 'i', 'ਈ': 'ee', 'ਉ': 'u', 'ਊ': 'oo',
    'ਏ': 'e', 'ਐ': 'ai', 'ਓ': 'o', 'ਔ': 'au',
  },
  consonants: {
    'ਕ': 'k', 'ਖ': 'kh', 'ਗ': 'g', 'ਘ': 'gh', 'ਙ': 'ng',
    'ਚ': 'ch', 'ਛ': 'chh', 'ਜ': 'j', 'ਝ': 'jh', 'ਞ': 'nj',
    'ਟ': 't', 'ਠ': 'th', 'ਡ': 'd', 'ਢ': 'dh', 'ਣ': 'n',
    'ਤ': 't', 'ਥ': 'th', 'ਦ': 'd', 'ਧ': 'dh', 'ਨ': 'n',
    'ਪ': 'p', 'ਫ': 'ph', 'ਬ': 'b', 'ਭ': 'bh', 'ਮ': 'm',
    'ਯ': 'y', 'ਰ': 'r', 'ਲ': 'l', 'ਵ': 'v', 'ੜ': 'r',
    'ਸ਼': 'sh', 'ਸ': 's', 'ਹ': 'h', 'ਖ਼': 'kh', 'ਗ਼': 'gh', 'ਜ਼': 'z', 'ਫ਼': 'f',
  },
  matras: {
    'ਾ': 'aa', 'ਿ': 'i', 'ੀ': 'ee', 'ੁ': 'u', 'ੂ': 'oo',
    'ੇ': 'e', 'ੈ': 'ai', 'ੋ': 'o', 'ੌ': 'au',
  },
  signs: { 'ਂ': 'n', 'ੰ': 'n', 'ੱ': '', 'ਃ': 'h', '਼': '', '\u0A3C': '' },
  special: { '\u0A38\u0A3C': 'sh', '\u0A16\u0A3C': 'kh', '\u0A17\u0A3C': 'gh', '\u0A1C\u0A3C': 'z', '\u0A2B\u0A3C': 'f' },
  dropFinalSchwa: true,
};

class ScriptTransliteratorRegistry {
  constructor() {
    this.handlers = new Map();
  }

  register(iso, spec) {
    this.handlers.set(iso, spec);
    return this;
  }

  transliterate(text, iso = null) {
    const raw = String(text || '');
    if (!raw) return '';
    const detected = iso && this.handlers.has(iso) ? iso : detectIndicScript(raw);
    if (!detected || !this.handlers.has(detected)) return raw;

    // Preserve Tamil Grantha conjunct before generic pass
    let working = raw;
    if (detected === 'ta') {
      working = working.replace(/க்ஷ/g, 'ksh').replace(/ஶ்ரீ/g, 'sri');
    }

    // Multi-script mixed lines run through each detected Indic script cleanly
    let result = transliterateAbugida(working, this.handlers.get(detected));
    for (const { iso: otherIso, re } of SCRIPT_RANGE_TESTS) {
      if (otherIso !== detected && re.test(result) && this.handlers.has(otherIso)) {
        result = transliterateAbugida(result, this.handlers.get(otherIso));
      }
    }
    return result;
  }
}

export const scriptTransliteratorRegistry = new ScriptTransliteratorRegistry()
  .register('ta', TAMIL_SPEC)
  .register('te', TELUGU_SPEC)
  .register('hi', DEVANAGARI_SPEC)
  .register('ml', MALAYALAM_SPEC)
  .register('kn', KANNADA_SPEC)
  .register('bn', BENGALI_SPEC)
  .register('pa', GURMUKHI_SPEC);

export function transliterateTextToRoman(text, isoHint = null) {
  return scriptTransliteratorRegistry.transliterate(text, isoHint);
}

/**
 * Transliterates an array of lyric lines ({ timeSec, text, isInstrumental })
 * preserving exact timestamps for smooth synchronized auto-scrolling.
 */
export function transliterateLinesToRoman(lines, requestedMode = 'roman') {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { lines: [], transliteratedCount: 0, detectedIso: null };
  }

  const mode = normalizeLyricsScriptMode(requestedMode);
  const modeMeta = ROMAN_SCRIPT_MODES.find((m) => m.id === mode);
  const sampleText = lines.slice(0, 18).map((l) => l?.text || '').join(' ');
  const detectedIso = detectIndicScript(sampleText);
  const hintIso = modeMeta?.iso || detectedIso || null;

  let transliteratedCount = 0;
  const output = lines.map((line) => {
    if (!line || line.isInstrumental || !line.text) {
      return line;
    }
    const lineIso = detectIndicScript(line.text) || hintIso;
    if (!lineIso || !hasNonLatinIndicScript(line.text)) {
      return { ...line };
    }
    const converted = transliterateTextToRoman(line.text, lineIso);
    if (converted && converted !== line.text) {
      transliteratedCount += 1;
    }
    return {
      timeSec: line.timeSec,
      isInstrumental: Boolean(line.isInstrumental),
      text: converted || line.text,
    };
  });

  return {
    lines: output,
    transliteratedCount,
    detectedIso: detectedIso || hintIso,
    label: getRomanLabelForIso(detectedIso || hintIso),
  };
}
