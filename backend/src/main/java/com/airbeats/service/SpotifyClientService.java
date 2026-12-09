package com.airbeats.service;

import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import com.airbeats.repository.TrackRepository;
import com.airbeats.security.ExternalMediaSafetyValidator;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class SpotifyClientService {

    private static final Logger log = LoggerFactory.getLogger(SpotifyClientService.class);

    private final WebClient authWebClient;
    private final WebClient apiWebClient;
    private final TrackRepository trackRepository;
    private final ExternalMediaSafetyValidator safetyValidator;
    private final String clientId;
    private final String clientSecret;

    private final ReentrantLock tokenLock = new ReentrantLock();
    private volatile String cachedAccessToken;
    private volatile Instant tokenExpiresAt = Instant.EPOCH;

    public SpotifyClientService(
            @Qualifier("spotifyAuthWebClient") WebClient authWebClient,
            @Qualifier("spotifyApiWebClient") WebClient apiWebClient,
            TrackRepository trackRepository,
            ExternalMediaSafetyValidator safetyValidator,
            @Value("${app.spotify.client-id:}") String clientId,
            @Value("${app.spotify.client-secret:}") String clientSecret) {
        this.authWebClient = authWebClient;
        this.apiWebClient = apiWebClient;
        this.trackRepository = trackRepository;
        this.safetyValidator = safetyValidator;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
    }

    public boolean isConfigured() {
        return StringUtils.hasText(clientId) && StringUtils.hasText(clientSecret);
    }

    @Transactional
    public List<Track> searchAndCacheTracks(String query, int limit) {
        if (!isConfigured()) {
            return List.of();
        }

        try {
            String accessToken = getAccessToken();
            JsonNode response = apiWebClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search")
                            .queryParam("q", query)
                            .queryParam("type", "track")
                            .queryParam("limit", Math.min(Math.max(limit, 1), 30))
                            .build())
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (response == null || !response.has("tracks")) {
                return List.of();
            }

            JsonNode items = response.path("tracks").path("items");
            List<Track> synced = new ArrayList<>();
            for (JsonNode item : items) {
                Track saved = upsertSpotifyTrack(item);
                if (saved != null) {
                    synced.add(saved);
                }
            }
            return synced;
        } catch (Exception ex) {
            log.warn("Spotify search failed, falling back to open music providers: {}", ex.getMessage());
            return List.of();
        }
    }

    private Track upsertSpotifyTrack(JsonNode item) {
        String spotifyId = safetyValidator.sanitizeText(item.path("id").asText(null), 128, null);
        if (spotifyId == null) {
            return null;
        }

        Track track = trackRepository
                .findByExternalSourceAndExternalTrackId(ExternalSource.SPOTIFY, spotifyId)
                .orElseGet(Track::new);

        track.setExternalSource(ExternalSource.SPOTIFY);
        track.setExternalTrackId(spotifyId);
        track.setTitle(safetyValidator.sanitizeText(item.path("name").asText(null), 200, "Unknown Title"));
        track.setArtistName(safetyValidator.sanitizeText(extractArtists(item.path("artists")), 200, "Unknown Artist"));
        track.setAlbumName(safetyValidator.sanitizeText(item.path("album").path("name").asText(null), 200, null));
        track.setAlbumArtUrl(safetyValidator.validateTrustedArtworkUrl(extractAlbumArt(item.path("album").path("images"))));

        String rawPreview = item.path("preview_url").isNull() ? null : item.path("preview_url").asText(null);
        String safePreview = safetyValidator.validateTrustedAudioUrl(rawPreview);
        track.setPreviewUrl(safePreview);
        if (track.getStreamUrl() == null && safePreview != null) {
            track.setStreamUrl(safePreview);
        }

        int durationMs = Math.max(1000, item.path("duration_ms").asInt(30000));
        track.setDurationMs(durationMs);
        track.setExplicitContent(item.path("explicit").asBoolean(false));
        track.setPopularityScore(item.path("popularity").asInt(50));
        track.setPremiumOnly(false);
        track.setIsrc(safetyValidator.sanitizeText(item.path("external_ids").path("isrc").asText(null), 32, null));

        return trackRepository.save(track);
    }

    private String getAccessToken() {
        if (cachedAccessToken != null && Instant.now().isBefore(tokenExpiresAt.minusSeconds(30))) {
            return cachedAccessToken;
        }
        tokenLock.lock();
        try {
            if (cachedAccessToken != null && Instant.now().isBefore(tokenExpiresAt.minusSeconds(30))) {
                return cachedAccessToken;
            }
            String basicAuth = Base64.getEncoder()
                    .encodeToString((clientId + ":" + clientSecret).getBytes(StandardCharsets.UTF_8));

            MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
            formData.add("grant_type", "client_credentials");

            JsonNode tokenResponse = authWebClient.post()
                    .header(HttpHeaders.AUTHORIZATION, "Basic " + basicAuth)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(BodyInserters.fromFormData(formData))
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (tokenResponse == null || !tokenResponse.has("access_token")) {
                throw new IllegalStateException("Failed to obtain Spotify client-credentials token.");
            }
            cachedAccessToken = tokenResponse.get("access_token").asText();
            long expiresIn = tokenResponse.path("expires_in").asLong(3600);
            tokenExpiresAt = Instant.now().plusSeconds(expiresIn);
            return cachedAccessToken;
        } finally {
            tokenLock.unlock();
        }
    }

    private String extractArtists(JsonNode artistsNode) {
        if (!artistsNode.isArray() || artistsNode.isEmpty()) {
            return "Unknown Artist";
        }
        List<String> names = new ArrayList<>();
        for (JsonNode artist : artistsNode) {
            String name = artist.path("name").asText(null);
            if (name != null) {
                names.add(name);
            }
        }
        return names.isEmpty() ? "Unknown Artist" : String.join(", ", names);
    }

    private String extractAlbumArt(JsonNode imagesNode) {
        if (!imagesNode.isArray() || imagesNode.isEmpty()) {
            return null;
        }
        return imagesNode.get(0).path("url").asText(null);
    }
}
