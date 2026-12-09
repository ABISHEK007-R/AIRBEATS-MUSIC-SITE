package com.airbeats.service;

import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import com.airbeats.repository.TrackRepository;
import com.airbeats.security.ExternalMediaSafetyValidator;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayList;
import java.util.List;

/**
 * Retrieves songs from trusted open HTTPS music providers (iTunes Search API & Deezer Public API)
 * and strictly validates/sanitizes every external URL and metadata field before caching in Oracle DB.
 */
@Service
public class OpenMusicSearchService {

    private static final Logger log = LoggerFactory.getLogger(OpenMusicSearchService.class);

    private final WebClient itunesWebClient;
    private final WebClient deezerWebClient;
    private final TrackRepository trackRepository;
    private final ExternalMediaSafetyValidator safetyValidator;

    public OpenMusicSearchService(
            @Qualifier("itunesWebClient") WebClient itunesWebClient,
            @Qualifier("deezerWebClient") WebClient deezerWebClient,
            TrackRepository trackRepository,
            ExternalMediaSafetyValidator safetyValidator) {
        this.itunesWebClient = itunesWebClient;
        this.deezerWebClient = deezerWebClient;
        this.trackRepository = trackRepository;
        this.safetyValidator = safetyValidator;
    }

    @Transactional
    public List<Track> searchOpenCatalog(String query, int limit) {
        int boundedLimit = Math.min(Math.max(limit, 1), 25);
        List<Track> results = searchItunes(query, boundedLimit);
        if (results.isEmpty()) {
            results = searchDeezer(query, boundedLimit);
        }
        return results;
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
