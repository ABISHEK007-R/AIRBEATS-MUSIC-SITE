package com.airbeats.service;

import com.airbeats.dto.request.CreateInternalTrackRequest;
import com.airbeats.dto.response.StreamAccessResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.RoleName;
import com.airbeats.entity.Track;
import com.airbeats.exception.PremiumRequiredException;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.TrackRepository;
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

    public MusicCatalogService(TrackRepository trackRepository, SpotifyClientService spotifyClientService) {
        this.trackRepository = trackRepository;
        this.spotifyClientService = spotifyClientService;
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
                        245000, false, 92),
                buildDemoTrack("airbeats-002", "Velvet Horizon", "Luna & The Echoes", "Starlight Sessions",
                        "Indie Pop", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
                        218000, false, 88),
                buildDemoTrack("airbeats-003", "Quantum Pulse (Studio Master)", "Kairo Beats", "Hi-Fi Exclusives",
                        "Ambient Techno", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
                        274000, true, 96),
                buildDemoTrack("airbeats-004", "Golden Hour Acoustic", "Maya Lin", "Unplugged Vol. 2",
                        "Acoustic", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
                        196000, false, 84),
                buildDemoTrack("airbeats-005", "Obsidian Bassline (Lossless Cut)", "Vortex Audio", "Club Vault",
                        "Deep House", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
                        262000, true, 95)
        );
        trackRepository.saveAll(starterTracks);
    }

    @Transactional
    public List<TrackResponse> searchTracks(String query, int limit, UserPrincipal principal) {
        boolean isPremium = hasPremiumAccess(principal);
        int boundedLimit = Math.min(Math.max(limit, 1), 30);

        List<Track> spotifyResults = spotifyClientService.searchAndCacheTracks(query.trim(), boundedLimit);
        List<Track> tracks = spotifyResults.isEmpty()
                ? trackRepository.searchLocalCatalog(query.trim(), PageRequest.of(0, boundedLimit))
                : spotifyResults;

        return tracks.stream()
                .map(track -> TrackResponse.from(track, isPremium))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<TrackResponse> getFeaturedTracks(int limit, UserPrincipal principal) {
        boolean isPremium = hasPremiumAccess(principal);
        int boundedLimit = Math.min(Math.max(limit, 1), 30);

        return trackRepository.findAllByOrderByPopularityScoreDesc(PageRequest.of(0, boundedLimit))
                .stream()
                .map(track -> TrackResponse.from(track, isPremium))
                .toList();
    }

    @Transactional(readOnly = true)
    public StreamAccessResponse getStreamAccess(Long trackId, Integer requestedKbps, UserPrincipal principal) {
        Track track = trackRepository.findById(trackId)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found."));

        boolean isPremium = hasPremiumAccess(principal);

        if (track.isPremiumOnly() && !isPremium) {
            throw new PremiumRequiredException(
                    "This exclusive track requires an active AirBeats Premium subscription.");
        }

        if (requestedKbps != null && requestedKbps > 128 && !isPremium) {
            throw new PremiumRequiredException(
                    "High-fidelity 320 kbps streaming requires AirBeats Premium.");
        }

        String resolvedUrl = track.getStreamUrl() != null ? track.getStreamUrl() : track.getPreviewUrl();
        if (resolvedUrl == null) {
            throw new ResourceNotFoundException("No playable audio stream is available for this track.");
        }

        int grantedKbps = isPremium ? 320 : 128;
        return new StreamAccessResponse(
                track.getId(),
                track.getTitle(),
                track.getArtistName(),
                resolvedUrl,
                grantedKbps,
                isPremium,
                track.isPremiumOnly()
        );
    }

    @Transactional
    public TrackResponse createInternalTrack(CreateInternalTrackRequest request) {
        Track track = new Track();
        track.setExternalSource(ExternalSource.INTERNAL);
        track.setExternalTrackId("internal-" + UUID.randomUUID());
        track.setTitle(request.title().trim());
        track.setArtistName(request.artistName().trim());
        track.setAlbumName(request.albumName());
        track.setAlbumArtUrl(request.albumArtUrl());
        track.setStreamUrl(request.streamUrl().trim());
        track.setPreviewUrl(request.streamUrl().trim());
        track.setDurationMs(request.durationMs());
        track.setGenre(request.genre());
        track.setExplicitContent(request.explicitContent());
        track.setPremiumOnly(request.premiumOnly());
        track.setPopularityScore(80);
        return TrackResponse.from(trackRepository.save(track), true);
    }

    public boolean hasPremiumAccess(UserPrincipal principal) {
        return principal.getAuthorities().stream()
                .anyMatch(auth -> auth.getAuthority().equals(RoleName.ROLE_PREMIUM_USER.name())
                        || auth.getAuthority().equals(RoleName.ROLE_ADMIN.name()));
    }

    private Track buildDemoTrack(
            String extId, String title, String artist, String album,
            String genre, String streamUrl, int durationMs, boolean premiumOnly, int popularity) {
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
        track.setPremiumOnly(premiumOnly);
        track.setPopularityScore(popularity);
        return track;
    }
}
