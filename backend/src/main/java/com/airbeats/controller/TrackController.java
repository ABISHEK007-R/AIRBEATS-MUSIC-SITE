package com.airbeats.controller;

import com.airbeats.dto.response.StreamAccessResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.security.UserPrincipal;
import com.airbeats.service.MusicCatalogService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/tracks")
@Validated
public class TrackController {

    private final MusicCatalogService musicCatalogService;

    public TrackController(MusicCatalogService musicCatalogService) {
        this.musicCatalogService = musicCatalogService;
    }

    @GetMapping("/search")
    public ResponseEntity<List<TrackResponse>> search(
            @RequestParam("q") @NotBlank @Size(max = 100) String query,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) @Size(max = 10) String country,
            @RequestParam(required = false) @Size(max = 80) String state,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(musicCatalogService.searchTracks(query, limit, country, state, principal));
    }

    @GetMapping("/featured")
    public ResponseEntity<List<TrackResponse>> featured(
            @RequestParam(defaultValue = "10") int limit,
            @RequestParam(required = false) @Size(max = 10) String country,
            @RequestParam(required = false) @Size(max = 80) String state,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(musicCatalogService.getFeaturedTracks(limit, country, state, principal));
    }

    @GetMapping("/{trackId}/stream")
    public ResponseEntity<StreamAccessResponse> stream(
            @PathVariable Long trackId,
            @RequestParam(required = false) Integer quality,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(musicCatalogService.getStreamAccess(trackId, quality, principal));
    }
}
