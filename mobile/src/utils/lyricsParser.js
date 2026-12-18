const LRC_TIMESTAMP_RE = /^\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

const SCRIPT_TO_ISO = [
  { iso: 'hi', re: /[\u0900-\u097F]/ },
  { iso: 'pa', re: /[\u0A00-\u0A7F]/ },
  { iso: 'bn', re: /[\u0980-\u09FF]/ },
  { iso: 'ta', re: /[\u0B80-\u0BFF]/ },
  { iso: 'te', re: /[\u0C00-\u0C7F]/ },
  { iso: 'kn', re: /[\u0C80-\u0CFF]/ },
  { iso: 'ml', re: /[\u0D00-\u0D7F]/ },
  { iso: 'ko', re: /[\uAC00-\uD7AF]/ },
  { iso: 'ja', re: /[\u3040-\u30FF]/ },
];

const TRACK_LANG_TO_ISO = {
  hindi: 'hi',
  marathi: 'mr',
  punjabi: 'pa',
  telugu: 'te',
  malayalam: 'ml',
  kannada: 'kn',
  bengali: 'bn',
  tamil: 'ta',
  japanese: 'ja',
  korean: 'ko',
  french: 'fr',
  german: 'de',
  spanish: 'es',
  portuguese: 'pt',
  english: 'en',
};

export function sanitizeLyricLineText(rawText) {
  return String(rawText || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;|&gt;/gi, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLrcSyncedLyrics(lrcText) {
  if (typeof lrcText !== 'string' || !lrcText.trim()) return [];
  const rawLines = lrcText.split(/\r?\n/);
  const parsed = [];

  for (const row of rawLines) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    const match = LRC_TIMESTAMP_RE.exec(trimmed);
    if (!match) continue;
    const mins = Number(match[1]) || 0;
    const secs = Number(match[2]) || 0;
    const fracRaw = match[3] || '0';
    const fracSec = Number(fracRaw.padEnd(3, '0')) / 1000;
    const timeSec = Math.max(0, mins * 60 + secs + fracSec);
    const text = sanitizeLyricLineText(match[4] || '');
    parsed.push({
      timeSec,
      text: text || '♪',
      isInstrumental: !text,
    });
  }

  return parsed.sort((a, b) => a.timeSec - b.timeSec);
}

export function parsePlainLyricsLines(plainText) {
  if (typeof plainText !== 'string' || !plainText.trim()) return [];
  const raw = plainText
    .replace(/<br\s*\/?>/gi, '\n')
    .split(/\r?\n/);
  const lines = [];
  for (const row of raw) {
    const clean = sanitizeLyricLineText(row);
    if (!clean) continue;
    lines.push({ timeSec: null, text: clean, isInstrumental: false });
  }
  return lines;
}

export function findActiveLyricIndex(lines, positionSec = 0) {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  if (typeof lines[0]?.timeSec !== 'number') return -1;

  const pos = Math.max(0, Number(positionSec) || 0);
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i]?.timeSec;
    if (typeof t === 'number' && pos >= t - 0.15) {
      active = i;
    } else if (typeof t === 'number' && pos < t - 0.15) {
      break;
    }
  }
  return active;
}

export function estimatePlainLyricIndex(lines, positionSec = 0, durationSec = 0) {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  const dur = Math.max(1, Number(durationSec) || 180);
  const pos = Math.max(0, Number(positionSec) || 0);
  const ratio = Math.min(0.999, Math.max(0, pos / dur));
  return Math.min(lines.length - 1, Math.floor(ratio * lines.length));
}

export function detectLyricsLanguageIso(lines = [], track = null) {
  const sample = (Array.isArray(lines) ? lines : [])
    .slice(0, 12)
    .map((l) => l?.text || '')
    .join(' ');
  for (const { iso, re } of SCRIPT_TO_ISO) {
    if (re.test(sample)) return iso;
  }
  const trackLang = String(track?.language || '').trim().toLowerCase();
  if (trackLang && TRACK_LANG_TO_ISO[trackLang]) {
    return TRACK_LANG_TO_ISO[trackLang];
  }
  return 'en';
}

export function areLyricsPredominantlyEnglish(lines = [], track = null) {
  const sample = (Array.isArray(lines) ? lines : [])
    .slice(0, 15)
    .map((l) => l?.text || '')
    .join(' ')
    .trim();
  if (!sample) return true;
  if (SCRIPT_TO_ISO.some(({ re }) => re.test(sample))) return false;
  const iso = detectLyricsLanguageIso(lines, track);
  if (iso && iso !== 'en') {
    const engWords = /\b(the|and|you|love|heart|night|with|that|this|for|from|when|here)\b/i;
    return engWords.test(sample);
  }
  return true;
}
