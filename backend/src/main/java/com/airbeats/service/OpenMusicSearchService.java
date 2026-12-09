package com.airbeats.service;

import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import com.airbeats.repository.TrackRepository;
import com.airbeats.security.ExternalMediaSafetyValidator;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.reactive.function.client.WebClient;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;

/**
 * Retrieves full-length tracks primarily from the open Audius API (with iTunes/Deezer fallback)
 * and enforces strict HTTPS, single-hop redirect validation, audio Content-Type inspection,
 * and XSS/injection metadata sanitization.
 */
@Service
public class OpenMusicSearchService {

    private static final Logger log = LoggerFactory.getLogger(OpenMusicSearchService.class);

    private final WebClient audiusWebClient;
    private final WebClient itunesWebClient;
    private final WebClient deezerWebClient;
    private final WebClient streamInspectWebClient;
    private final TrackRepository trackRepository;
    private final ExternalMediaSafetyValidator safetyValidator;

    public OpenMusicSearchService(
            @Qualifier("audiusWebClient") WebClient audiusWebClient,
            @Qualifier("itunesWebClient") WebClient itunesWebClient,
            @Qualifier("deezerWebClient") WebClient deezerWebClient,
            @Qualifier("safeStreamInspectWebClient") WebClient streamInspectWebClient,
            TrackRepository trackRepository,
            ExternalMediaSafetyValidator safetyValidator) {
        this.audiusWebClient = audiusWebClient;
        this.itunesWebClient = itunesWebClient;
        this.deezerWebClient = deezerWebClient;
        this.streamInspectWebClient = streamInspectWebClient;
        this.trackRepository = trackRepository;
        this.safetyValidator = safetyValidator;
    }

    @Transactional
    public List<Track> searchOpenCatalog(String query, int limit) {
        int boundedLimit = Math.min(Math.max(limit, 1), 25);
        List<Track> results = searchAudiusFullTracks(query, boundedLimit);
        if (results.isEmpty()) {
            results = searchItunes(query, boundedLimit);
        }
        if (results.isEmpty()) {
            results = searchDeezer(query, boundedLimit);
        }
        return results;
    }

    /**
     * Safely resolves a single-hop Audius stream redirect and verifies audio Content-Type.
     */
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
                // Prefer full-length songs (skip short snippets <= 35s).
                if (durationSec <= 35 || !item.path("is_streamable").asBoolean(true)) {
                    continue;
                }

                String trackId = safetyValidator.sanitizeText(item.path("id").asText(null), 64, null);
                if (trackId == null) continue;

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
                track.setTitle(safetyValidator.sanitizeText(item.path("title").asText(null), 200, "Unknown Track"));
                track.setArtistName(safetyValidator.sanitizeText(item.path("user").path("name").asText(null), 200, "Unknown Artist"));
                track.setAlbumName(safetyValidator.sanitizeText(item.path("mood").asText(null), 200, "Full Track"));
                track.setAlbumArtUrl(safeArtwork);
                track.setPreviewUrl(streamEndpoint);
                track.setStreamUrl(streamEndpoint);
                track.setDurationMs(durationSec * 1000);
                track.setGenre(safetyValidator.sanitizeText(item.path("genre").asText(null), 80, null));
                track.setExplicitContent(false);
                track.setPremiumOnly(false);
                track.setPopularityScore(90);

                synced.add(trackRepository.save(track));
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Audius full-track lookup unavailable: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<Track> searchItunes(String query, int limit) {
        try {
            JsonNode root = itunesWebClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search")
                            .queryParam("term", query)
                            .queryParam("media", "music")
                            .queryParam("entity", "song")
                            .queryParam("limit", limit)
                            .build())
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (root == null || !root.path("results").isArray()) {
                return List.of();
            }

            List<Track> synced = new ArrayList<>();
            for (JsonNode item : root.path("results")) {
                String trackId = safetyValidator.sanitizeText(item.path("trackId").asText(null), 64, null);
                String safeAudioUrl = safetyValidator.validateTrustedAudioUrl(item.path("previewUrl").asText(null));
                if (trackId == null || safeAudioUrl == null) {
                    continue;
                }

                String rawArt = item.path("artworkUrl100").asText(null);
                String hiResArt = rawArt != null ? rawArt.replace("100x100bb", "500x500bb") : null;
                String safeArtwork = safetyValidator.validateTrustedArtworkUrl(hiResArt);

                Track track = trackRepository
                        .findByExternalSourceAndExternalTrackId(ExternalSource.ITUNES, trackId)
                        .orElseGet(Track::new);

                track.setExternalSource(ExternalSource.ITUNES);
                track.setExternalTrackId(trackId);
                track.setTitle(safetyValidator.sanitizeText(item.path("trackName").asText(null), 200, "Unknown Track"));
                track.setArtistName(safetyValidator.sanitizeText(item.path("artistName").asText(null), 200, "Unknown Artist"));
                track.setAlbumName(safetyValidator.sanitizeText(item.path("collectionName").asText(null), 200, null));
                track.setAlbumArtUrl(safeArtwork);
                track.setPreviewUrl(safeAudioUrl);
                track.setStreamUrl(safeAudioUrl);
                track.setDurationMs(Math.max(1000, item.path("trackTimeMillis").asInt(30000)));
                track.setGenre(safetyValidator.sanitizeText(item.path("primaryGenreName").asText(null), 80, null));
                track.setExplicitContent("explicit".equalsIgnoreCase(item.path("trackExplicitness").asText("")));
                track.setPremiumOnly(false);
                track.setPopularityScore(85);

                synced.add(trackRepository.save(track));
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Open iTunes catalog lookup unavailable: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<Track> searchDeezer(String query, int limit) {
        try {
            JsonNode root = deezerWebClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search")
                            .queryParam("q", query)
                            .queryParam("limit", limit)
                            .build())
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (root == null || !root.path("data").isArray()) {
                return List.of();
            }

            List<Track> synced = new ArrayList<>();
            for (JsonNode item : root.path("data")) {
                String trackId = safetyValidator.sanitizeText(item.path("id").asText(null), 64, null);
                String safeAudioUrl = safetyValidator.validateTrustedAudioUrl(item.path("preview").asText(null));
                if (trackId == null || safeAudioUrl == null) {
                    continue;
                }

                String safeArtwork = safetyValidator.validateTrustedArtworkUrl(
                        item.path("album").path("cover_medium").asText(null));

                Track track = trackRepository
                        .findByExternalSourceAndExternalTrackId(ExternalSource.DEEZER, trackId)
                        .orElseGet(Track::new);

                track.setExternalSource(ExternalSource.DEEZER);
                track.setExternalTrackId(trackId);
                track.setTitle(safetyValidator.sanitizeText(item.path("title").asText(null), 200, "Unknown Track"));
                track.setArtistName(safetyValidator.sanitizeText(item.path("artist").path("name").asText(null), 200, "Unknown Artist"));
                track.setAlbumName(safetyValidator.sanitizeText(item.path("album").path("title").asText(null), 200, null));
                track.setAlbumArtUrl(safeArtwork);
                track.setPreviewUrl(safeAudioUrl);
                track.setStreamUrl(safeAudioUrl);
                track.setDurationMs(Math.max(1000, item.path("duration").asInt(30) * 1000));
                track.setExplicitContent(item.path("explicit_lyrics").asBoolean(false));
                track.setPremiumOnly(false);
                track.setPopularityScore(80);

                synced.add(trackRepository.save(track));
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Open Deezer catalog lookup unavailable: {}", ex.getMessage());
            return List.of();
        }
    }
}
