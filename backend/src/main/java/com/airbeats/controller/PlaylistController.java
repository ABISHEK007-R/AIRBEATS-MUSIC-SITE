package com.airbeats.controller;

import com.airbeats.dto.request.AddTrackToPlaylistRequest;
import com.airbeats.dto.request.CreatePlaylistRequest;
import com.airbeats.dto.request.ReorderPlaylistTracksRequest;
import com.airbeats.dto.request.UpdatePlaylistRequest;
import com.airbeats.dto.response.PlaylistResponse;
import com.airbeats.security.UserPrincipal;
import com.airbeats.service.PlaylistService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/playlists")
public class PlaylistController {

    private final PlaylistService playlistService;

    public PlaylistController(PlaylistService playlistService) {
        this.playlistService = playlistService;
    }

    @GetMapping("/me")
    public ResponseEntity<List<PlaylistResponse>> myPlaylists(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.getMyPlaylists(principal));
    }

    @GetMapping("/{publicId}")
    public ResponseEntity<PlaylistResponse> getPlaylist(
            @PathVariable String publicId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.getPlaylist(publicId, principal));
    }

    @PostMapping
    public ResponseEntity<PlaylistResponse> createPlaylist(
            @Valid @RequestBody CreatePlaylistRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(playlistService.createPlaylist(request, principal));
    }

    @PatchMapping("/{publicId}")
    public ResponseEntity<PlaylistResponse> updatePlaylist(
            @PathVariable String publicId,
            @Valid @RequestBody UpdatePlaylistRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.updatePlaylist(publicId, request, principal));
    }

    @DeleteMapping("/{publicId}")
    public ResponseEntity<Void> deletePlaylist(
            @PathVariable String publicId,
            @AuthenticationPrincipal UserPrincipal principal) {
        playlistService.deletePlaylist(publicId, principal);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{publicId}/tracks")
    public ResponseEntity<PlaylistResponse> addTrack(
            @PathVariable String publicId,
            @Valid @RequestBody AddTrackToPlaylistRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.addTrack(publicId, request.trackId(), principal));
    }

    @DeleteMapping("/{publicId}/tracks/{trackId}")
    public ResponseEntity<PlaylistResponse> removeTrack(
            @PathVariable String publicId,
            @PathVariable Long trackId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.removeTrack(publicId, trackId, principal));
    }

    @PutMapping("/{publicId}/tracks/reorder")
    public ResponseEntity<PlaylistResponse> reorderTracks(
            @PathVariable String publicId,
            @Valid @RequestBody ReorderPlaylistTracksRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(playlistService.reorderTracks(publicId, request, principal));
    }
}
