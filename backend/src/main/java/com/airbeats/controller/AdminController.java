package com.airbeats.controller;

import com.airbeats.dto.request.AdminTierUpdateRequest;
import com.airbeats.dto.request.AdminUserStatusRequest;
import com.airbeats.dto.request.CreateInternalTrackRequest;
import com.airbeats.dto.response.AdminMetricsResponse;
import com.airbeats.dto.response.AdminUserSummaryResponse;
import com.airbeats.dto.response.SecurityAuditLogResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.entity.AuditSeverity;
import com.airbeats.security.UserPrincipal;
import com.airbeats.service.AdminService;
import com.airbeats.service.AuditService;
import com.airbeats.service.MusicCatalogService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;
    private final MusicCatalogService musicCatalogService;
    private final AuditService auditService;

    public AdminController(
            AdminService adminService,
            MusicCatalogService musicCatalogService,
            AuditService auditService) {
        this.adminService = adminService;
        this.musicCatalogService = musicCatalogService;
        this.auditService = auditService;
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
            @Valid @RequestBody AdminTierUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(adminService.updateUserTier(publicId, request, principal.getPublicId()));
    }

    @PatchMapping("/users/{publicId}/status")
    public ResponseEntity<AdminUserSummaryResponse> updateUserStatus(
            @PathVariable String publicId,
            @Valid @RequestBody AdminUserStatusRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(adminService.updateUserStatus(publicId, request, principal.getPublicId()));
    }

    @GetMapping("/tracks")
    public ResponseEntity<Page<TrackResponse>> listTracks(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ResponseEntity.ok(adminService.listCatalogTracks(page, size));
    }

    @PostMapping("/tracks")
    public ResponseEntity<TrackResponse> createExclusiveTrack(
            @Valid @RequestBody CreateInternalTrackRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        TrackResponse created = musicCatalogService.createInternalTrack(request);
        auditService.record(
                "ADMIN_TRACK_CREATED",
                AuditSeverity.INFO,
                principal.getPublicId(),
                String.valueOf(created.id()),
                null,
                null,
                "Published track '" + created.title() + "' (premiumOnly=" + created.premiumOnly() + ")"
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/tracks/{trackId}")
    public ResponseEntity<Void> deleteTrack(
            @PathVariable Long trackId,
            @AuthenticationPrincipal UserPrincipal principal) {
        adminService.deleteTrack(trackId, principal.getPublicId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<Page<SecurityAuditLogResponse>> listAuditLogs(
            @RequestParam(required = false) AuditSeverity severity,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ResponseEntity.ok(auditService.listLogs(severity, page, size));
    }
}
