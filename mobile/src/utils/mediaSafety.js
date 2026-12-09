const HTML_TAG_RE = /<[^>]*>/g;
const SCRIPT_RE = /(javascript:|vbscript:|data:|onerror\s*=|onload\s*=|onclick\s*=)/i;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

// Hard ringtone, notification, alarm, and SFX exclusion patterns
const RINGTONE_OR_SFX_RE =
  /\b(ringtone|ring\s*tone|caller\s*tune|hellotune|jio\s*tune|notification|alert\s*tone|alarm\s*tone|sfx|sound\s*effect|sample\s*pack|snippet|teaser|promo|whatsapp\s*status|sms\s*tone|message\s*tone)\b/i;

// Unoriginal edits / covers / remixes used to prioritize official original releases
const UNORIGINAL_MODIFIER_RE =
  /\b(cover|tribute|karaoke|instrumental|8d\s*audio|8d|slowed|reverb|sped\s*up|nightcore|lofi|lo-fi|remix|mashup|reaction|tutorial|loop|1\s*hour|extended\s*loop)\b/i;

const BLOCKED_EXTENSIONS = [
  '.exe', '.msi', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.apk', '.aab',
  '.ipa', '.dll', '.so', '.dylib', '.jar', '.class', '.js', '.mjs', '.cjs',
  '.html', '.htm', '.xhtml', '.svg', '.php', '.py', '.rb', '.pl',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.iso', '.dmg', '.pkg',
];

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac', '.mp4'];
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

// Strictly full-length audio CDNs only — NO 30-second preview hosts.
const TRUSTED_AUDIO_HOSTS = [
  'aac.saavncdn.com',
  '.saavncdn.com',
  'api.audius.co',
  'creatornode.audius.co',
  '.audius.co',
  'www.soundhelix.com',
];

const TRUSTED_ARTWORK_HOSTS = [
  '.saavncdn.com',
  'i.ytimg.com',
  'yt3.ggpht.com',
  '.wikimedia.org',
  '.mzstatic.com',
  '.audius.co',
  '.open-audio-validator.com',
  '.monophonic.digital',
];

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function matchesHost(host, patterns) {
  return patterns.some((pattern) => {
    if (pattern.startsWith('.')) {
      const root = pattern.slice(1);
      return host === root || host.endsWith(pattern);
    }
    return host === pattern;
  });
}

function parseSafeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.replace(CONTROL_CHARS_RE, '').trim();
  if (!trimmed || trimmed.length > 1024 || SCRIPT_RE.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      IPV4_RE.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const mediaSafety = {
  sanitizeText(raw, maxLen = 160, fallback = '') {
    if (typeof raw !== 'string') return fallback;
    const decoded = decodeHtmlEntities(raw);
    const cleaned = decoded
      .replace(CONTROL_CHARS_RE, ' ')
      .replace(HTML_TAG_RE, '')
      .replace(SCRIPT_RE, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return fallback;
    return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen).trim();
  },

  isRingtoneOrJunkTrack({ title, albumName, genre, durationMs }) {
    const combined = `${title || ''} ${albumName || ''} ${genre || ''}`;
    if (RINGTONE_OR_SFX_RE.test(combined)) {
      return true;
    }
    // Strictly reject any clip or short preview under 60 seconds.
    return Number(durationMs || 0) < 60000;
  },

  hasUnoriginalModifier(text, query = '') {
    const qLower = String(query || '').toLowerCase();
    const match = UNORIGINAL_MODIFIER_RE.exec(String(text || ''));
    if (!match) return false;
    return !qLower.includes(match[1].toLowerCase());
  },

  validateTrustedAudioUrl(rawUrl) {
    const parsed = parseSafeHttpsUrl(rawUrl);
    if (!parsed) return null;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    // Explicitly block known 30-second preview subdomains/paths
    if (host.startsWith('preview.') || host === 'p.scdn.co' || host.includes('itunes.apple.com') || path.includes('preview')) {
      return null;
    }

    if (!matchesHost(host, TRUSTED_AUDIO_HOSTS)) return null;
    if (BLOCKED_EXTENSIONS.some((ext) => path.endsWith(ext))) return null;

    const isAudiusStream =
      (host === 'api.audius.co' && path.includes('/tracks/') && path.endsWith('/stream')) ||
      (host.endsWith('audius.co') && path.startsWith('/tracks/cidstream/'));

    if (!isAudiusStream && !ALLOWED_AUDIO_EXTENSIONS.some((ext) => path.endsWith(ext))) {
      return null;
    }
    return parsed.toString();
  },

  validateTrustedArtworkUrl(rawUrl) {
    const parsed = parseSafeHttpsUrl(rawUrl);
    if (!parsed) return null;
    const host = parsed.hostname.toLowerCase();
    if (!matchesHost(host, TRUSTED_ARTWORK_HOSTS)) return null;

    const path = parsed.pathname.toLowerCase();
    if (BLOCKED_EXTENSIONS.some((ext) => path.endsWith(ext))) return null;

    const isYtAvatar = host === 'yt3.ggpht.com';
    if (!isYtAvatar && !ALLOWED_IMAGE_EXTENSIONS.some((ext) => path.endsWith(ext))) {
      return null;
    }
    return parsed.toString();
  },

  isValidAudioContentType(contentType) {
    if (typeof contentType !== 'string') return true;
    const lower = contentType.toLowerCase();
    return (
      lower.startsWith('audio/') ||
      lower.startsWith('application/ogg') ||
      lower.startsWith('video/mp4') ||
      lower.startsWith('application/octet-stream')
    );
  },

  sanitizeTrack(track, { filterRingtones = true } = {}) {
    if (!track || typeof track !== 'object') return null;
    const playbackUrl = this.validateTrustedAudioUrl(track.playbackUrl || track.streamUrl || track.previewUrl);
    if (!playbackUrl) return null;

    const title = this.sanitizeText(track.title, 160, 'Unknown Track');
    const artistName = this.sanitizeText(track.artistName, 160, 'Unknown Artist');
    const albumName = this.sanitizeText(track.albumName, 160, null);
    const genre = this.sanitizeText(track.genre, 80, null);

    if (
      filterRingtones &&
      this.isRingtoneOrJunkTrack({
        title,
        albumName,
        genre,
        durationMs: track.durationMs,
      })
    ) {
      return null;
    }

    return {
      ...track,
      title,
      artistName,
      albumName,
      genre,
      albumArtUrl: this.validateTrustedArtworkUrl(track.albumArtUrl),
      playbackUrl,
      premiumOnly: false,
      streamable: true,
      audioQualityKbps: track.audioQualityKbps || 320,
      adFree: true,
    };
  },
};
