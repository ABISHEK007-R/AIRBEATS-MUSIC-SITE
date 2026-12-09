package com.airbeats.service;

import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import com.airbeats.repository.TrackRepository;
import com.airbeats.security.ExternalMediaSafetyValidator;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.reactive.function.client.WebClient;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Searches YouTube first to evaluate popularity and originality (preferring verified
 * official artist releases over covers, remixes, slowed edits, karaoke, or ringtones),
 * then resolves full-length 320kbps HTTPS streams from trusted open CDNs with zero 30s clips.
 */
@Service
public class OpenMusicSearchService {

    private static final Logger log = LoggerFactory.getLogger(OpenMusicSearchService.class);
    private static final byte[] SAAVN_KEY = "38346591".getBytes(StandardCharsets.US_ASCII);

    private final WebClient youtubeWebClient;
    private final WebClient saavnWebClient;
    private final WebClient audiusWebClient;
    private final WebClient streamInspectWebClient;
    private final TrackRepository trackRepository;
    private final ExternalMediaSafetyValidator safetyValidator;

    public OpenMusicSearchService(
            @Qualifier("youtubeWebClient") WebClient youtubeWebClient,
            @Qualifier("saavnWebClient") WebClient saavnWebClient,
            @Qualifier("audiusWebClient") WebClient audiusWebClient,
            @Qualifier("safeStreamInspectWebClient") WebClient streamInspectWebClient,
            TrackRepository trackRepository,
            ExternalMediaSafetyValidator safetyValidator) {
        this.youtubeWebClient = youtubeWebClient;
        this.saavnWebClient = saavnWebClient;
        this.audiusWebClient = audiusWebClient;
        this.streamInspectWebClient = streamInspectWebClient;
        this.trackRepository = trackRepository;
        this.safetyValidator = safetyValidator;
    }

    @Transactional
    public List<Track> searchOpenCatalog(String query, int limit, String countryCode, String state) {
        int boundedLimit = Math.min(Math.max(limit, 1), 25);
        String cc = normalizeCountryCode(countryCode);

        List<YouTubeCandidate> ytCandidates = searchYouTubeVerified(query, cc);
        List<String> resolvedQueries = new ArrayList<>();
        resolvedQueries.add(query);
        for (int i = 0; i < Math.min(2, ytCandidates.size()); i++) {
            String canonical = (ytCandidates.get(i).canonicalTitle + " " + ytCandidates.get(i).canonicalArtist).trim();
            if (!canonical.isEmpty() && !canonical.equalsIgnoreCase(query)) {
                resolvedQueries.add(canonical);
            }
        }

        Map<String, Track> unique = new LinkedHashMap<>();
        for (String q : resolvedQueries) {
            for (Track t : searchSaavnFullTracks(q, cc, boundedLimit)) {
                unique.putIfAbsent(t.getExternalSource() + ":" + t.getExternalTrackId(), t);
            }
        }
        for (Track t : searchAudiusFullTracks(resolvedQueries.get(resolvedQueries.size() - 1), boundedLimit)) {
            unique.putIfAbsent(t.getExternalSource() + ":" + t.getExternalTrackId(), t);
        }

        String qLower = query.toLowerCase(Locale.ROOT).trim();
        String stateLower = state == null ? "" : state.toLowerCase(Locale.ROOT).trim();

        return unique.values().stream()
                .sorted(Comparator.comparingInt((Track t) -> scoreTrack(t, qLower, ytCandidates, stateLower)).reversed())
                .limit(boundedLimit)
                .toList();
    }

    public String resolveAndVerifyStreamUrl(String streamUrl) {
        String safeInitial = safetyValidator.validateTrustedAudioUrl(streamUrl);
        if (safeInitial == null) {
            return null;
        }
        if (!safeInitial.contains("api.audius.co/v1/tracks/")) {
            return safeInitial;
        }
        try {
            ResponseEntity<Void> firstHop = streamInspectWebClient.head()
                    .uri(URI.create(safeInitial))
                    .retrieve()
                    .toBodilessEntity()
                    .block();

            if (firstHop == null) return null;
            URI location = firstHop.getHeaders().getLocation();
            String candidate = location != null ? location.toString() : safeInitial;
            String safeTarget = safetyValidator.validateTrustedAudioUrl(candidate);
            if (safeTarget == null) {
                return null;
            }

            ResponseEntity<Void> mediaCheck = streamInspectWebClient.head()
                    .uri(URI.create(safeTarget))
                    .retrieve()
                    .toBodilessEntity()
                    .block();

            if (mediaCheck != null && mediaCheck.getHeaders().getContentType() != null) {
                String contentType = mediaCheck.getHeaders().getContentType().toString();
                if (!safetyValidator.isValidAudioContentType(contentType)) {
                    return null;
                }
            }
            return safeTarget;
        } catch (Exception ex) {
            log.warn("Audius stream verification failed: {}", ex.getMessage());
            return null;
        }
    }

    private List<YouTubeCandidate> searchYouTubeVerified(String query, String cc) {
        try {
            Map<String, Object> payload = Map.of(
                    "context", Map.of("client", Map.of(
                            "clientName", "WEB",
                            "clientVersion", "2.20241120.01.00",
                            "hl", "en",
                            "gl", cc)),
                    "query", query
            );

            JsonNode root = youtubeWebClient.post()
                    .uri("/youtubei/v1/search?prettyPrint=false")
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(payload)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (root == null) return List.of();
            JsonNode sections = root.path("contents")
                    .path("twoColumnSearchResultsRenderer")
                    .path("primaryContents")
                    .path("sectionListRenderer")
                    .path("contents");

            List<YouTubeCandidate> list = new ArrayList<>();
            for (JsonNode section : sections) {
                for (JsonNode item : section.path("itemSectionRenderer").path("contents")) {
                    JsonNode v = item.path("videoRenderer");
                    if (v.isMissingNode()) continue;

                    String rawTitle = safetyValidator.sanitizeText(v.path("title").path("runs").path(0).path("text").asText(null), 180, null);
                    String owner = safetyValidator.sanitizeText(v.path("ownerText").path("runs").path(0).path("text").asText(null), 120, "");
                    int durationMs = parseDurationMs(v.path("lengthText").path("simpleText").asText(""));
                    if (rawTitle == null || durationMs < 60000 || durationMs > 900000) continue;
                    if (safetyValidator.isRingtoneOrJunk(rawTitle, "", "", durationMs, "YOUTUBE")) continue;

                    boolean verifiedArtist = false;
                    for (JsonNode b : v.path("ownerBadges")) {
                        if ("BADGE_STYLE_TYPE_VERIFIED_ARTIST".equals(b.path("metadataBadgeRenderer").path("style").asText())) {
                            verifiedArtist = true;
                        }
                    }
                    long views = parseViews(v.path("viewCountText").path("simpleText").asText(""));
                    String cleanedTitle = stripYouTubeNoise(rawTitle);
                    String cleanedArtist = owner.replaceAll("(?i)\\s*-\\s*Topic$", "").trim();

                    int ytScore = scoreYouTubeCandidate(rawTitle, cleanedTitle, owner, verifiedArtist, views, durationMs, query);
                    list.add(new YouTubeCandidate(cleanedTitle, cleanedArtist, verifiedArtist, views, ytScore));
                }
            }
            return list.stream()
                    .sorted(Comparator.comparingInt((YouTubeCandidate c) -> c.score).reversed())
                    .limit(6)
                    .toList();
        } catch (Exception ex) {
            log.debug("YouTube search skipped: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<Track> searchSaavnFullTracks(String query, String cc, int limit) {
        try {
            JsonNode root = saavnWebClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/api.php")
                            .queryParam("__call", "search.getResults")
                            .queryParam("_format", "json")
                            .queryParam("_marker", "0")
                            .queryParam("cc", cc.toLowerCase(Locale.ROOT))
                            .queryParam("includeMetaTags", "1")
                            .queryParam("n", limit)
                            .queryParam("q", query)
                            .build())
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (root == null || !root.path("results").isArray()) {
                return List.of();
            }

            List<Track> synced = new ArrayList<>();
            for (JsonNode item : root.path("results")) {
                if (synced.size() >= limit) break;
                int durationSec = item.path("duration").asInt(0);
                String encrypted = item.path("encrypted_media_url").asText(null);
                if (durationSec < 60 || encrypted == null) continue;

                boolean has320 = "true".equalsIgnoreCase(item.path("320kbps").asText());
                String decodedUrl = decryptSaavnMediaUrl(encrypted, has320);
                String safeAudioUrl = safetyValidator.validateTrustedAudioUrl(decodedUrl);
                String trackId = safetyValidator.sanitizeText(item.path("id").asText(null), 64, null);
                if (trackId == null || safeAudioUrl == null) continue;

                String title = safetyValidator.sanitizeText(item.path("song").asText(null), 200, "Unknown Track");
                String album = safetyValidator.sanitizeText(item.path("album").asText(null), 200, "Single");
                String artist = safetyValidator.sanitizeText(item.path("primary_artists").asText(null), 200, "Unknown Artist");
                if (safetyValidator.isRingtoneOrJunk(title, album, null, durationSec * 1000, "SAAVN")) continue;

                String rawArt = item.path("image").asText(null);
                String hiResArt = rawArt != null ? rawArt.replaceFirst("(?i)^http://", "https://").replace("150x150", "500x500") : null;
                String safeArtwork = safetyValidator.validateTrustedArtworkUrl(hiResArt);

                Track track = trackRepository
                        .findByExternalSourceAndExternalTrackId(ExternalSource.SAAVN, trackId)
                        .orElseGet(Track::new);

                track.setExternalSource(ExternalSource.SAAVN);
                track.setExternalTrackId(trackId);
                track.setTitle(title);
                track.setArtistName(artist);
                track.setAlbumName(album);
                track.setAlbumArtUrl(safeArtwork);
                track.setPreviewUrl(safeAudioUrl);
                track.setStreamUrl(safeAudioUrl);
                track.setDurationMs(durationSec * 1000);
                track.setGenre("Official Full Audio");
                track.setExplicitContent("1".equals(item.path("explicit_content").asText()));
                track.setPremiumOnly(false);
                track.setPopularityScore(92);

                synced.add(trackRepository.save(track));
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Saavn full-track lookup unavailable: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<Track> searchAudiusFullTracks(String query, int limit) {
        try {
            JsonNode root = audiusWebClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/v1/tracks/search")
                            .queryParam("query", query)
                            .queryParam("app_name", "AirBeats")
                            .build())
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (root == null || !root.path("data").isArray()) {
                return List.of();
            }

            List<Track> synced = new ArrayList<>();
            for (JsonNode item : root.path("data")) {
                if (synced.size() >= limit) break;

                int durationSec = item.path("duration").asInt(0);
                if (durationSec < 90 || !item.path("is_streamable").asBoolean(true)) {
                    continue;
                }

                String trackId = safetyValidator.sanitizeText(item.path("id").asText(null), 64, null);
                if (trackId == null) continue;

                String title = safetyValidator.sanitizeText(item.path("title").asText(null), 200, "Unknown Track");
                String album = safetyValidator.sanitizeText(item.path("mood").asText(null), 200, "Full Track");
                String genre = safetyValidator.sanitizeText(item.path("genre").asText(null), 80, null);
                if (safetyValidator.isRingtoneOrJunk(title, album, genre, durationSec * 1000, "AUDIUS")) {
                    continue;
                }

                String streamEndpoint = "https://api.audius.co/v1/tracks/" + trackId + "/stream?app_name=AirBeats";
                if (safetyValidator.validateTrustedAudioUrl(streamEndpoint) == null) {
                    continue;
                }

                String rawArt = item.path("artwork").path("480x480").asText(null);
                String safeArtwork = safetyValidator.validateTrustedArtworkUrl(rawArt);

                Track track = trackRepository
                        .findByExternalSourceAndExternalTrackId(ExternalSource.AUDIUS, trackId)
                        .orElseGet(Track::new);

                track.setExternalSource(ExternalSource.AUDIUS);
                track.setExternalTrackId(trackId);
                track.setTitle(title);
                track.setArtistName(safetyValidator.sanitizeText(item.path("user").path("name").asText(null), 200, "Unknown Artist"));
                track.setAlbumName(album);
                track.setAlbumArtUrl(safeArtwork);
                track.setPreviewUrl(streamEndpoint);
                track.setStreamUrl(streamEndpoint);
                track.setDurationMs(durationSec * 1000);
                track.setGenre(genre);
                track.setExplicitContent(false);
                track.setPremiumOnly(false);
                track.setPopularityScore(85);

                synced.add(trackRepository.save(track));
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Audius full-track lookup unavailable: {}", ex.getMessage());
            return List.of();
        }
    }

    private int scoreTrack(Track t, String qLower, List<YouTubeCandidate> ytCandidates, String stateLower) {
        String title = t.getTitle() == null ? "" : t.getTitle().toLowerCase(Locale.ROOT);
        String artist = t.getArtistName() == null ? "" : t.getArtistName().toLowerCase(Locale.ROOT);
        int score = 0;

        if (title.equals(qLower)) score += 130;
        else if (title.startsWith(qLower)) score += 90;
        else if (title.contains(qLower)) score += 65;

        if (artist.contains(qLower)) score += 45;
        if (t.getExternalSource() == ExternalSource.SAAVN) score += 45;

        for (int i = 0; i < Math.min(2, ytCandidates.size()); i++) {
            YouTubeCandidate yt = ytCandidates.get(i);
            if (!yt.canonicalTitle.isEmpty() && title.contains(yt.canonicalTitle.toLowerCase(Locale.ROOT).split("\\s+")[0])) {
                score += (2 - i) * 40 + (yt.verifiedArtist ? 35 : 15);
                break;
            }
        }
        if (safetyValidator.hasUnoriginalModifier(t.getTitle(), qLower)) {
            score -= 110;
        }
        if (!stateLower.isEmpty() && (title.contains(stateLower) || artist.contains(stateLower))) {
            score += 18;
        }
        score += Math.min(30, t.getPopularityScore() / 3);
        return score;
    }

    private int scoreYouTubeCandidate(
            String rawTitle, String cleanTitle, String owner, boolean verifiedArtist, long views, int durationMs, String query) {
        String qLower = query.toLowerCase(Locale.ROOT);
        String rLower = rawTitle.toLowerCase(Locale.ROOT);
        int score = 0;
        if (cleanTitle.toLowerCase(Locale.ROOT).equals(qLower)) score += 130;
        else if (rLower.contains(qLower)) score += 75;
        if (verifiedArtist) score += 75;
        if (owner.toLowerCase(Locale.ROOT).endsWith("- topic")) score += 55;
        if (rLower.contains("official audio") || rLower.contains("official music video")) score += 50;
        if (safetyValidator.hasUnoriginalModifier(rawTitle, query)) score -= 130;
        if (durationMs >= 110000 && durationMs <= 380000) score += 25;
        score += (int) Math.min(68, Math.round(Math.log10(Math.max(10L, views)) * 7));
        return score;
    }

    private String decryptSaavnMediaUrl(String encryptedBase64, boolean has320) {
        try {
            byte[] cipherBytes = Base64.getDecoder().decode(encryptedBase64);
            Cipher cipher = Cipher.getInstance("DES/ECB/PKCS5Padding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(SAAVN_KEY, "DES"));
            String rawUrl = new String(cipher.doFinal(cipherBytes), StandardCharsets.UTF_8);
            return rawUrl.replaceFirst("(?i)^http://", "https://")
                    .replaceFirst("_96\\.mp4$", has320 ? "_320.mp4" : "_160.mp4");
        } catch (Exception ex) {
            return null;
        }
    }

    private String stripYouTubeNoise(String rawTitle) {
        String stripped = rawTitle
                .replaceAll("(?i)\\[[^\\]]*(official|audio|video|4k|hd|lyrics|mv)[^\\]]*\\]", " ")
                .replaceAll("(?i)\\([^)]*(official|audio|video|4k|hd|lyrics|mv|full\\s*song)[^)]*\\)", " ")
                .replaceAll("\\|.*$", " ")
                .replaceAll("\\s+", " ")
                .trim();
        int dash = stripped.indexOf(" - ");
        return (dash > 0 && dash < stripped.length() - 3) ? stripped.substring(dash + 3).trim() : stripped;
    }

    private int parseDurationMs(String len) {
        if (len == null || len.isEmpty()) return 0;
        String[] parts = len.trim().split(":");
        try {
            if (parts.length == 2) return (Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1])) * 1000;
            if (parts.length == 3) return (Integer.parseInt(parts[0]) * 3600 + Integer.parseInt(parts[1]) * 60 + Integer.parseInt(parts[2])) * 1000;
        } catch (NumberFormatException ignored) {
            return 0;
        }
        return 0;
    }

    private long parseViews(String viewsText) {
        if (viewsText == null || viewsText.isEmpty()) return 0;
        String digits = viewsText.replaceAll("[^0-9]", "");
        if (digits.isEmpty()) return 0;
        try {
            return Long.parseLong(digits);
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    private String normalizeCountryCode(String raw) {
        if (raw == null || !raw.matches("^[a-zA-Z]{2}$")) {
            return "IN";
        }
        return raw.toUpperCase(Locale.ROOT);
    }

    private record YouTubeCandidate(
            String canonicalTitle,
            String canonicalArtist,
            boolean verifiedArtist,
            long views,
            int score) {
    }
}
