package com.airbeats.controller;

import com.airbeats.dto.request.AdminTierUpdateRequest;
import com.airbeats.dto.request.AdminUserStatusRequest;
import com.airbeats.dto.request.CreateInternalTrackRequest;
import com.airbeats.dto.response.AdminMetricsResponse;
import com.airbeats.dto.response.AdminUserSummaryResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.service.AdminService;
import com.airbeats.service.MusicCatalogService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;
    private final MusicCatalogService musicCatalogService;

    public AdminController(AdminService adminService, MusicCatalogService musicCatalogService) {
        this.adminService = adminService;
        this.musicCatalogService = musicCatalogService;
    }

    @GetMapping("/metrics")
    public ResponseEntity<AdminMetricsResponse> getMetrics() {
        return ResponseEntity.ok(adminService.getSiteMetrics());
    }

    @GetMapping("/users")
    public ResponseEntity<Page<AdminUserSummaryResponse>> listUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminService.listUsers(page, size));
    }

    @PatchMapping("/users/{publicId}/tier")
    public ResponseEntity<AdminUserSummaryResponse> updateUserTier(
            @PathVariable String publicId,
            @Valid @RequestBody AdminTierUpdateRequest request) {
        return ResponseEntity.ok(adminService.updateUserTier(publicId, request));
    }

    @PatchMapping("/users/{publicId}/status")
    public ResponseEntity<AdminUserSummaryResponse> updateUserStatus(
            @PathVariable String publicId,
            @Valid @RequestBody AdminUserStatusRequest request) {
        return ResponseEntity.ok(adminService.updateUserStatus(publicId, request));
    }

    @PostMapping("/tracks")
    public ResponseEntity<TrackResponse> createExclusiveTrack(
            @Valid @RequestBody CreateInternalTrackRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(musicCatalogService.createInternalTrack(request));
    }
}
