package com.airbeats.service;

import com.airbeats.dto.request.CreateInternalTrackRequest;
import com.airbeats.dto.response.StreamAccessResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.TrackRepository;
import com.airbeats.security.ExternalMediaSafetyValidator;
import com.airbeats.security.UserPrincipal;
import jakarta.annotation.PostConstruct;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class MusicCatalogService {

    private final TrackRepository trackRepository;
    private final SpotifyClientService spotifyClientService;
    private final OpenMusicSearchService openMusicSearchService;
    private final ExternalMediaSafetyValidator safetyValidator;

    public MusicCatalogService(
            TrackRepository trackRepository,
            SpotifyClientService spotifyClientService,
            OpenMusicSearchService openMusicSearchService,
            ExternalMediaSafetyValidator safetyValidator) {
        this.trackRepository = trackRepository;
        this.spotifyClientService = spotifyClientService;
        this.openMusicSearchService = openMusicSearchService;
        this.safetyValidator = safetyValidator;
    }

    @PostConstruct
    @Transactional
    public void ensureFallbackCatalogSeeded() {
        if (trackRepository.count() > 0) {
            return;
        }
        List<Track> starterTracks = List.of(
                buildDemoTrack("airbeats-001", "Neon Skyline", "Synthwave Collective", "Midnight Drive",
                        "Electronic", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
                        245000, 92),
                buildDemoTrack("airbeats-002", "Velvet Horizon", "Luna & The Echoes", "Starlight Sessions",
                        "Indie Pop", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
                        218000, 88),
                buildDemoTrack("airbeats-003", "Quantum Pulse (Studio Master)", "Kairo Beats", "Hi-Fi Sessions",
                        "Ambient Techno", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
                        274000, 96),
                buildDemoTrack("airbeats-004", "Golden Hour Acoustic", "Maya Lin", "Unplugged Vol. 2",
                        "Acoustic", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
                        196000, 84),
                buildDemoTrack("airbeats-005", "Obsidian Bassline (Lossless Cut)", "Vortex Audio", "Club Sessions",
                        "Deep House", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
                        262000, 95)
        );
        trackRepository.saveAll(starterTracks);
    }

    @Transactional
    public List<TrackResponse> searchTracks(
            String query, int limit, String country, String state, UserPrincipal principal) {
        String safeQuery = safetyValidator.sanitizeText(query, 100, "");
        if (safeQuery.isEmpty()) {
            return getFeaturedTracks(limit, country, state, principal);
        }
        int boundedLimit = Math.min(Math.max(limit, 1), 30);

        List<Track> tracks = openMusicSearchService.searchOpenCatalog(safeQuery, boundedLimit, country, state);
        if (tracks.isEmpty()) {
            tracks = spotifyClientService.searchAndCacheTracks(safeQuery, boundedLimit);
        }
        if (tracks.isEmpty()) {
            tracks = trackRepository.searchLocalCatalog(safeQuery, PageRequest.of(0, boundedLimit));
        }

        return tracks.stream()
                .map(track -> TrackResponse.from(track, true))
                .toList();
    }

    @Transactional
    public List<TrackResponse> getFeaturedTracks(
            int limit, String country, String state, UserPrincipal principal) {
        int boundedLimit = Math.min(Math.max(limit, 1), 30);
        if (state != null && !state.isBlank()) {
            String safeStateQuery = safetyValidator.sanitizeText(state + " hits", 100, "");
            if (!safeStateQuery.isEmpty()) {
                List<Track> regional = openMusicSearchService.searchOpenCatalog(
                        safeStateQuery, boundedLimit, country, state);
                if (!regional.isEmpty()) {
                    return regional.stream().map(t -> TrackResponse.from(t, true)).toList();
                }
            }
        }

        return trackRepository.findAllByOrderByPopularityScoreDesc(PageRequest.of(0, boundedLimit))
                .stream()
                .map(track -> TrackResponse.from(track, true))
                .toList();
    }

    @Transactional(readOnly = true)
    public StreamAccessResponse getStreamAccess(Long trackId, Integer requestedKbps, UserPrincipal principal) {
        Track track = trackRepository.findById(trackId)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found."));

        String resolvedUrl = track.getStreamUrl() != null ? track.getStreamUrl() : track.getPreviewUrl();
        String validatedUrl = openMusicSearchService.resolveAndVerifyStreamUrl(resolvedUrl);
        if (validatedUrl == null) {
            throw new ResourceNotFoundException("No verified playable audio stream is available for this track.");
        }

        return new StreamAccessResponse(
                track.getId(),
                track.getTitle(),
                track.getArtistName(),
                validatedUrl,
                320,
                true,
                false
        );
    }

    @Transactional
    public TrackResponse createInternalTrack(CreateInternalTrackRequest request) {
        String safeStreamUrl = safetyValidator.validateTrustedAudioUrl(request.streamUrl());
        if (safeStreamUrl == null) {
            throw new IllegalArgumentException(
                    "Stream URL must be an HTTPS audio URL from a trusted domain.");
        }

        Track track = new Track();
        track.setExternalSource(ExternalSource.INTERNAL);
        track.setExternalTrackId("internal-" + UUID.randomUUID());
        track.setTitle(safetyValidator.sanitizeText(request.title(), 200, "Untitled"));
        track.setArtistName(safetyValidator.sanitizeText(request.artistName(), 200, "Unknown Artist"));
        track.setAlbumName(safetyValidator.sanitizeText(request.albumName(), 200, null));
        track.setAlbumArtUrl(safetyValidator.validateTrustedArtworkUrl(request.albumArtUrl()));
        track.setStreamUrl(safeStreamUrl);
        track.setPreviewUrl(safeStreamUrl);
        track.setDurationMs(request.durationMs());
        track.setGenre(safetyValidator.sanitizeText(request.genre(), 80, null));
        track.setExplicitContent(request.explicitContent());
        track.setPremiumOnly(false);
        track.setPopularityScore(80);
        return TrackResponse.from(trackRepository.save(track), true);
    }

    public boolean hasPremiumAccess(UserPrincipal principal) {
        return true;
    }

    private Track buildDemoTrack(
            String extId, String title, String artist, String album,
            String genre, String streamUrl, int durationMs, int popularity) {
        Track track = new Track();
        track.setExternalSource(ExternalSource.INTERNAL);
        track.setExternalTrackId(extId);
        track.setTitle(title);
        track.setArtistName(artist);
        track.setAlbumName(album);
        track.setGenre(genre);
        track.setStreamUrl(streamUrl);
        track.setPreviewUrl(streamUrl);
        track.setDurationMs(durationMs);
        track.setPremiumOnly(false);
        track.setPopularityScore(popularity);
        return track;
    }
}
