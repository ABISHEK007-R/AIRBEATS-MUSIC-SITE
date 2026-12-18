const LRC_TIMESTAMP_RE = /^\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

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
