package com.airbeats.security;

import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.net.InetAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Validates and sanitizes all third-party/external track metadata, stream URLs,
 * and artwork URLs as untrusted input to prevent XSS, SSRF, untrusted redirects,
 * and executable payload downloads.
 */
@Component
public class ExternalMediaSafetyValidator {

    private static final Pattern HTML_TAG_PATTERN = Pattern.compile("<[^>]*>");
    private static final Pattern SCRIPT_PROTOCOL_PATTERN =
            Pattern.compile("(?i)(javascript:|vbscript:|data:|onerror\\s*=|onload\\s*=|onclick\\s*=)");
    private static final Pattern CONTROL_CHARS_PATTERN =
            Pattern.compile("[\\u0000-\\u001F\\u007F\\u202A-\\u202E\\u2066-\\u2069]");
    private static final Pattern IPV4_PATTERN = Pattern.compile("^\\d{1,3}(\\.\\d{1,3}){3}$");
    private static final Pattern RINGTONE_OR_SFX_PATTERN = Pattern.compile(
            "(?i)\\b(ringtone|ring\\s*tone|caller\\s*tune|hellotune|jio\\s*tune|notification|alert\\s*tone|alarm\\s*tone|sfx|sound\\s*effect|sample\\s*pack|snippet|teaser|promo|whatsapp\\s*status|sms\\s*tone|message\\s*tone)\\b");
    private static final Pattern UNORIGINAL_MODIFIER_PATTERN = Pattern.compile(
            "(?i)\\b(cover|tribute|karaoke|instrumental|8d\\s*audio|8d|slowed|reverb|sped\\s*up|nightcore|lofi|lo-fi|remix|mashup|reaction|tutorial|loop|1\\s*hour|extended\\s*loop)\\b");

    public boolean isRingtoneOrJunk(String title, String album, String genre, int durationMs, String source) {
        String combined = (title == null ? "" : title) + " "
                + (album == null ? "" : album) + " "
                + (genre == null ? "" : genre);
        if (RINGTONE_OR_SFX_PATTERN.matcher(combined).find()) {
            return true;
        }
        return durationMs < 60000;
    }

    public boolean hasUnoriginalModifier(String text, String query) {
        if (!StringUtils.hasText(text)) return false;
        var m = UNORIGINAL_MODIFIER_PATTERN.matcher(text);
        if (!m.find()) return false;
        String qLower = query == null ? "" : query.toLowerCase(Locale.ROOT);
        return !qLower.contains(m.group(1).toLowerCase(Locale.ROOT));
    }

    private static final Set<String> BLOCKED_EXTENSIONS = Set.of(
            ".exe", ".msi", ".bat", ".cmd", ".sh", ".ps1", ".vbs", ".apk", ".aab",
            ".ipa", ".dll", ".so", ".dylib", ".jar", ".class", ".js", ".mjs", ".cjs",
            ".html", ".htm", ".xhtml", ".svg", ".php", ".py", ".rb", ".pl",
            ".zip", ".rar", ".7z", ".tar", ".gz", ".iso", ".dmg", ".pkg"
    );

    private static final Set<String> ALLOWED_AUDIO_EXTENSIONS = Set.of(
            ".mp3", ".m4a", ".aac", ".ogg", ".wav", ".flac", ".mp4"
    );

    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(
            ".jpg", ".jpeg", ".png", ".webp"
    );

    private static final List<String> TRUSTED_AUDIO_HOST_SUFFIXES = List.of(
            "aac.saavncdn.com",
            ".saavncdn.com",
            "api.audius.co",
            "creatornode.audius.co",
            ".audius.co",
            "www.soundhelix.com"
    );

    private static final List<String> TRUSTED_ARTWORK_HOST_SUFFIXES = List.of(
            ".saavncdn.com",
            "i.ytimg.com",
            "yt3.ggpht.com",
            ".mzstatic.com",
            ".audius.co",
            ".open-audio-validator.com",
            ".monophonic.digital"
    );

    public String sanitizeText(String raw, int maxLen, String fallback) {
        if (!StringUtils.hasText(raw)) {
            return fallback;
        }
        String decoded = raw
                .replace("&amp;", "&")
                .replace("&quot;", "\"")
                .replace("&#039;", "'")
                .replace("&#39;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">");
        String cleaned = CONTROL_CHARS_PATTERN.matcher(decoded).replaceAll(" ");
        cleaned = HTML_TAG_PATTERN.matcher(cleaned).replaceAll("");
        cleaned = SCRIPT_PROTOCOL_PATTERN.matcher(cleaned).replaceAll("");
        cleaned = cleaned.replaceAll("\\s+", " ").trim();
        if (cleaned.isEmpty()) {
            return fallback;
        }
        return cleaned.length() <= maxLen ? cleaned : cleaned.substring(0, maxLen).trim();
    }

    public String validateTrustedAudioUrl(String rawUrl) {
        URI uri = parseSafeHttpsUri(rawUrl);
        if (uri == null) {
            return null;
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase(Locale.ROOT);
        // Strictly reject 30-second preview subdomains and paths
        if (host.startsWith("preview.")
                || "p.scdn.co".equals(host)
                || host.contains("itunes.apple.com")
                || path.contains("preview")) {
            return null;
        }
        if (!matchesTrustedHost(host, TRUSTED_AUDIO_HOST_SUFFIXES)) {
            return null;
        }
        if (hasBlockedExtension(path)) {
            return null;
        }
        boolean isAudiusStream = ("api.audius.co".equals(host) && path.contains("/tracks/") && path.endsWith("/stream"))
                || (host.endsWith("audius.co") && path.startsWith("/tracks/cidstream/"));
        if (!isAudiusStream && !hasAllowedExtension(path, ALLOWED_AUDIO_EXTENSIONS)) {
            return null;
        }
        return uri.toString();
    }

    public String validateTrustedArtworkUrl(String rawUrl) {
        URI uri = parseSafeHttpsUri(rawUrl);
        if (uri == null) {
            return null;
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if (!matchesTrustedHost(host, TRUSTED_ARTWORK_HOST_SUFFIXES)) {
            return null;
        }
        String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase(Locale.ROOT);
        if (hasBlockedExtension(path)) {
            return null;
        }
        boolean isYtAvatar = "yt3.ggpht.com".equals(host);
        if (!isYtAvatar && !hasAllowedExtension(path, ALLOWED_IMAGE_EXTENSIONS)) {
            return null;
        }
        return uri.toString();
    }

    public boolean isValidAudioContentType(String contentType) {
        if (!StringUtils.hasText(contentType)) {
            return true;
        }
        String lower = contentType.toLowerCase(Locale.ROOT);
        return lower.startsWith("audio/")
                || lower.startsWith("application/ogg")
                || lower.startsWith("video/mp4")
                || lower.startsWith("application/octet-stream");
    }

    private URI parseSafeHttpsUri(String rawUrl) {
        if (!StringUtils.hasText(rawUrl) || rawUrl.length() > 1024) {
            return null;
        }
        String trimmed = CONTROL_CHARS_PATTERN.matcher(rawUrl.trim()).replaceAll("");
        if (SCRIPT_PROTOCOL_PATTERN.matcher(trimmed).find()) {
            return null;
        }
        try {
            URI uri = new URI(trimmed);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return null;
            }
            if (uri.getRawUserInfo() != null || uri.getPort() != -1) {
                return null;
            }
            String host = uri.getHost();
            if (!StringUtils.hasText(host)) {
                return null;
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            if ("localhost".equals(lowerHost)
                    || lowerHost.endsWith(".local")
                    || lowerHost.endsWith(".internal")
                    || IPV4_PATTERN.matcher(lowerHost).matches()
                    || lowerHost.contains(":")) {
                return null;
            }
            if (Character.isDigit(lowerHost.charAt(0)) && isIpLiteral(lowerHost)) {
                return null;
            }
            return uri;
        } catch (URISyntaxException ex) {
            return null;
        }
    }

    private boolean isIpLiteral(String host) {
        try {
            byte[] addr = InetAddress.getByName(host).getAddress();
            return addr != null && host.replace(".", "").chars().allMatch(Character::isDigit);
        } catch (Exception ex) {
            return true;
        }
    }

    private boolean matchesTrustedHost(String host, List<String> allowedPatterns) {
        for (String pattern : allowedPatterns) {
            if (pattern.startsWith(".")) {
                String root = pattern.substring(1);
                if (host.equals(root) || host.endsWith(pattern)) {
                    return true;
                }
            } else if (host.equals(pattern)) {
                return true;
            }
        }
        return false;
    }

    private boolean hasBlockedExtension(String lowerPath) {
        for (String ext : BLOCKED_EXTENSIONS) {
            if (lowerPath.endsWith(ext)) {
                return true;
            }
        }
        return false;
    }

    private boolean hasAllowedExtension(String lowerPath, Set<String> allowed) {
        for (String ext : allowed) {
            if (lowerPath.endsWith(ext)) {
                return true;
            }
        }
        return false;
    }
}
