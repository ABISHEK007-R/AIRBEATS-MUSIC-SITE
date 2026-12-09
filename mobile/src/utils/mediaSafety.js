const HTML_TAG_RE = /<[^>]*>/g;
const SCRIPT_RE = /(javascript:|vbscript:|data:|onerror\s*=|onload\s*=|onclick\s*=)/i;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

// Hard ringtone, notification, alarm, and SFX exclusion patterns
const RINGTONE_OR_SFX_RE =
  /\b(ringtone|ring\s*tone|caller\s*tune|hellotune|jio\s*tune|notification|alert\s*tone|alarm\s*tone|sfx|sound\s*effect|sample\s*pack|snippet|teaser|promo|type\s*beat|karaoke|instrumental\s*ringtone|sms\s*tone|message\s*tone)\b/i;

const BLOCKED_EXTENSIONS = [
  '.exe', '.msi', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.apk', '.aab',
  '.ipa', '.dll', '.so', '.dylib', '.jar', '.class', '.js', '.mjs', '.cjs',
  '.html', '.htm', '.xhtml', '.svg', '.php', '.py', '.rb', '.pl',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.iso', '.dmg', '.pkg',
];

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac'];
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

const TRUSTED_AUDIO_HOSTS = [
  'api.audius.co',
  'creatornode.audius.co',
  '.audius.co',
  'audio-ssl.itunes.apple.com',
  '.dzcdn.net',
  'p.scdn.co',
  'www.soundhelix.com',
];

const TRUSTED_ARTWORK_HOSTS = [
  '.mzstatic.com',
  '.dzcdn.net',
  'i.scdn.co',
  '.open-audio-validator.com',
  '.monophonic.digital',
  '.audius.co',
];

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
    const cleaned = raw
      .replace(CONTROL_CHARS_RE, ' ')
      .replace(HTML_TAG_RE, '')
      .replace(SCRIPT_RE, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return fallback;
    return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen).trim();
  },

  isRingtoneOrJunkTrack({ title, albumName, genre, durationMs, externalSource }) {
    const combined = `${title || ''} ${albumName || ''} ${genre || ''}`;
    if (RINGTONE_OR_SFX_RE.test(combined)) {
      return true;
    }
    const minDurationMs = externalSource === 'ITUNES' ? 75000 : 90000;
    if (Number(durationMs || 0) < minDurationMs) {
      return true;
    }
    return false;
  },

  validateTrustedAudioUrl(rawUrl) {
    const parsed = parseSafeHttpsUrl(rawUrl);
    if (!parsed) return null;
    const host = parsed.hostname.toLowerCase();
    if (!matchesHost(host, TRUSTED_AUDIO_HOSTS)) return null;

    const path = parsed.pathname.toLowerCase();
    if (BLOCKED_EXTENSIONS.some((ext) => path.endsWith(ext))) return null;

    const isSpotifyPreview = host === 'p.scdn.co' && path.startsWith('/mp3-preview/');
    const isAudiusStream =
      (host === 'api.audius.co' && path.includes('/tracks/') && path.endsWith('/stream')) ||
      (host.endsWith('audius.co') && path.startsWith('/tracks/cidstream/'));

    if (!isSpotifyPreview && !isAudiusStream && !ALLOWED_AUDIO_EXTENSIONS.some((ext) => path.endsWith(ext))) {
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

    const isSpotifyImg = host === 'i.scdn.co' && path.startsWith('/image/');
    if (!isSpotifyImg && !ALLOWED_IMAGE_EXTENSIONS.some((ext) => path.endsWith(ext))) {
      return null;
    }
    return parsed.toString();
  },

  isValidAudioContentType(contentType) {
    if (typeof contentType !== 'string') return false;
    const lower = contentType.toLowerCase();
    return lower.startsWith('audio/') || lower.startsWith('application/ogg');
  },

  sanitizeTrack(track, { filterRingtones = false } = {}) {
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
        externalSource: track.externalSource,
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
      audioQualityKbps: 320,
      adFree: true,
    };
  },
};
