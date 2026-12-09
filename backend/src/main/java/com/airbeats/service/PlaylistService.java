package com.airbeats.service;

import com.airbeats.dto.request.CreatePlaylistRequest;
import com.airbeats.dto.request.ReorderPlaylistTracksRequest;
import com.airbeats.dto.request.UpdatePlaylistRequest;
import com.airbeats.dto.response.PlaylistResponse;
import com.airbeats.entity.Playlist;
import com.airbeats.entity.PlaylistTrack;
import com.airbeats.entity.Track;
import com.airbeats.entity.User;
import com.airbeats.exception.DuplicateResourceException;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.PlaylistRepository;
import com.airbeats.repository.PlaylistTrackRepository;
import com.airbeats.repository.TrackRepository;
import com.airbeats.repository.UserRepository;
import com.airbeats.security.UserPrincipal;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class PlaylistService {

    private final PlaylistRepository playlistRepository;
    private final PlaylistTrackRepository playlistTrackRepository;
    private final TrackRepository trackRepository;
    private final UserRepository userRepository;
    private final MusicCatalogService musicCatalogService;

    public PlaylistService(
            PlaylistRepository playlistRepository,
            PlaylistTrackRepository playlistTrackRepository,
            TrackRepository trackRepository,
            UserRepository userRepository,
            MusicCatalogService musicCatalogService) {
        this.playlistRepository = playlistRepository;
        this.playlistTrackRepository = playlistTrackRepository;
        this.trackRepository = trackRepository;
        this.userRepository = userRepository;
        this.musicCatalogService = musicCatalogService;
    }

    @Transactional(readOnly = true)
    public List<PlaylistResponse> getMyPlaylists(UserPrincipal principal) {
        boolean isPremium = musicCatalogService.hasPremiumAccess(principal);
        return playlistRepository.findByOwnerIdOrderByUpdatedAtDesc(principal.getId())
                .stream()
                .map(playlist -> PlaylistResponse.from(playlist, isPremium))
                .toList();
    }

    @Transactional(readOnly = true)
    public PlaylistResponse getPlaylist(String publicId, UserPrincipal principal) {
        Playlist playlist = findPlaylistOrThrow(publicId);
        boolean isOwner = playlist.getOwner().getId().equals(principal.getId());
        if (!isOwner && !playlist.isPublicVisible()) {
            throw new AccessDeniedException("You do not have access to this private playlist.");
        }
        return PlaylistResponse.from(playlist, musicCatalogService.hasPremiumAccess(principal));
    }

    @Transactional
    public PlaylistResponse createPlaylist(CreatePlaylistRequest request, UserPrincipal principal) {
        User owner = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        String normalizedName = request.name().trim();
        if (playlistRepository.existsByOwnerIdAndNameIgnoreCase(owner.getId(), normalizedName)) {
            throw new DuplicateResourceException("A playlist with this name already exists.");
        }

        Playlist playlist = new Playlist();
        playlist.setOwner(owner);
        playlist.setName(normalizedName);
        playlist.setDescription(request.description() != null ? request.description().trim() : null);
        playlist.setCoverImageUrl(request.coverImageUrl());
        playlist.setPublicVisible(Boolean.TRUE.equals(request.publicVisible()));

        Playlist saved = playlistRepository.save(playlist);
        return PlaylistResponse.from(saved, musicCatalogService.hasPremiumAccess(principal));
    }

    @Transactional
    public PlaylistResponse updatePlaylist(String publicId, UpdatePlaylistRequest request, UserPrincipal principal) {
        Playlist playlist = findOwnedPlaylistOrThrow(publicId, principal.getId());

        if (request.name() != null && !request.name().isBlank()) {
            String normalizedName = request.name().trim();
            if (playlistRepository.existsByOwnerIdAndNameIgnoreCaseAndPublicIdNot(
                    principal.getId(), normalizedName, publicId)) {
                throw new DuplicateResourceException("A playlist with this name already exists.");
            }
            playlist.setName(normalizedName);
        }
        if (request.description() != null) {
            playlist.setDescription(request.description().trim());
        }
        if (request.coverImageUrl() != null) {
            playlist.setCoverImageUrl(request.coverImageUrl().isBlank() ? null : request.coverImageUrl().trim());
        }
        if (request.publicVisible() != null) {
            playlist.setPublicVisible(request.publicVisible());
        }

        Playlist saved = playlistRepository.save(playlist);
        return PlaylistResponse.from(saved, musicCatalogService.hasPremiumAccess(principal));
    }

    @Transactional
    public void deletePlaylist(String publicId, UserPrincipal principal) {
        Playlist playlist = findOwnedPlaylistOrThrow(publicId, principal.getId());
        playlistRepository.delete(playlist);
    }

    @Transactional
    public PlaylistResponse addTrack(String publicId, Long trackId, UserPrincipal principal) {
        Playlist playlist = findOwnedPlaylistOrThrow(publicId, principal.getId());
        Track track = trackRepository.findById(trackId)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found."));

        if (playlistTrackRepository.findByPlaylistIdAndTrackId(playlist.getId(), trackId).isPresent()) {
            throw new DuplicateResourceException("Track is already in this playlist.");
        }

        User actor = userRepository.getReferenceById(principal.getId());
        int nextPosition = playlistTrackRepository.findMaxPositionByPlaylistId(playlist.getId()) + 1;

        PlaylistTrack entry = new PlaylistTrack();
        entry.setPlaylist(playlist);
        entry.setTrack(track);
        entry.setPosition(nextPosition);
        entry.setAddedBy(actor);

        playlistTrackRepository.save(entry);
        playlist.getPlaylistTracks().add(entry);

        return PlaylistResponse.from(playlist, musicCatalogService.hasPremiumAccess(principal));
    }

    @Transactional
    public PlaylistResponse removeTrack(String publicId, Long trackId, UserPrincipal principal) {
        Playlist playlist = findOwnedPlaylistOrThrow(publicId, principal.getId());
        PlaylistTrack target = playlistTrackRepository.findByPlaylistIdAndTrackId(playlist.getId(), trackId)
                .orElseThrow(() -> new ResourceNotFoundException("Track is not in this playlist."));

        playlist.getPlaylistTracks().remove(target);
        playlistTrackRepository.delete(target);

        List<PlaylistTrack> remaining = playlistTrackRepository.findByPlaylistIdOrderByPositionAsc(playlist.getId());
        for (int i = 0; i < remaining.size(); i++) {
            remaining.get(i).setPosition(i);
        }
        playlistTrackRepository.saveAll(remaining);

        return PlaylistResponse.from(playlist, musicCatalogService.hasPremiumAccess(principal));
    }

    @Transactional
    public PlaylistResponse reorderTracks(
            String publicId, ReorderPlaylistTracksRequest request, UserPrincipal principal) {
        Playlist playlist = findOwnedPlaylistOrThrow(publicId, principal.getId());
        List<PlaylistTrack> current = playlistTrackRepository.findByPlaylistIdOrderByPositionAsc(playlist.getId());

        if (request.orderedTrackIds().size() != current.size()) {
            throw new IllegalArgumentException("Ordered track list must contain every track in the playlist.");
        }

        Map<Long, PlaylistTrack> byTrackId = current.stream()
                .collect(Collectors.toMap(pt -> pt.getTrack().getId(), Function.identity()));

        for (int i = 0; i < request.orderedTrackIds().size(); i++) {
            Long trackId = request.orderedTrackIds().get(i);
            PlaylistTrack pt = byTrackId.get(trackId);
            if (pt == null) {
                throw new IllegalArgumentException("Unknown track ID in reorder request: " + trackId);
            }
            pt.setPosition(i);
        }

        // UK_PL_TRACKS_POSITION is DEFERRABLE INITIALLY DEFERRED in Oracle, so batch update commits cleanly.
        playlistTrackRepository.saveAll(current);
        return PlaylistResponse.from(findPlaylistOrThrow(publicId), musicCatalogService.hasPremiumAccess(principal));
    }

    private Playlist findPlaylistOrThrow(String publicId) {
        return playlistRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("Playlist not found."));
    }

    private Playlist findOwnedPlaylistOrThrow(String publicId, Long ownerId) {
        Playlist playlist = findPlaylistOrThrow(publicId);
        if (!playlist.getOwner().getId().equals(ownerId)) {
            throw new AccessDeniedException("Only the playlist owner can modify this playlist.");
        }
        return playlist;
    }
}
