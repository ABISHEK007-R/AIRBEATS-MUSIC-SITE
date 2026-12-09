package com.airbeats.service;

import com.airbeats.dto.request.AdminTierUpdateRequest;
import com.airbeats.dto.request.AdminUserStatusRequest;
import com.airbeats.dto.response.AdminMetricsResponse;
import com.airbeats.dto.response.AdminUserSummaryResponse;
import com.airbeats.dto.response.TrackResponse;
import com.airbeats.entity.*;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserSubscriptionRepository subscriptionRepository;
    private final PaymentTransactionRepository paymentRepository;
    private final TrackRepository trackRepository;
    private final PlaylistRepository playlistRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuditService auditService;

    public AdminService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserSubscriptionRepository subscriptionRepository,
            PaymentTransactionRepository paymentRepository,
            TrackRepository trackRepository,
            PlaylistRepository playlistRepository,
            RefreshTokenRepository refreshTokenRepository,
            AuditService auditService) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.paymentRepository = paymentRepository;
        this.trackRepository = trackRepository;
        this.playlistRepository = playlistRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public AdminMetricsResponse getSiteMetrics() {
        return new AdminMetricsResponse(
                userRepository.count(),
                subscriptionRepository.countByStatus(SubscriptionStatus.ACTIVE),
                paymentRepository.sumAmountCentsByStatus(PaymentStatus.SUCCEEDED),
                trackRepository.count(),
                playlistRepository.count()
        );
    }

    @Transactional(readOnly = true)
    public Page<AdminUserSummaryResponse> listUsers(int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        return userRepository
                .findAll(PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(AdminUserSummaryResponse::from);
    }

    @Transactional(readOnly = true)
    public Page<TrackResponse> listCatalogTracks(int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        return trackRepository
                .findAll(PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(track -> TrackResponse.from(track, true));
    }

    @Transactional
    public void deleteTrack(Long trackId, String actorPublicId) {
        Track track = trackRepository.findById(trackId)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found."));
        trackRepository.delete(track);
        auditService.record(
                "ADMIN_TRACK_DELETED",
                AuditSeverity.WARN,
                actorPublicId,
                String.valueOf(trackId),
                null,
                null,
                "Deleted catalog track '" + track.getTitle() + "'"
        );
    }

    @Transactional
    public AdminUserSummaryResponse updateUserTier(
            String targetPublicId, AdminTierUpdateRequest request, String actorPublicId) {
        User user = userRepository.findByPublicId(targetPublicId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        Role premiumRole = roleRepository.findByName(RoleName.ROLE_PREMIUM_USER)
                .orElseThrow(() -> new ResourceNotFoundException("ROLE_PREMIUM_USER is not seeded."));

        if (Boolean.TRUE.equals(request.premium())) {
            if (!user.hasRole(RoleName.ROLE_PREMIUM_USER)) {
                user.getRoles().add(premiumRole);
            }
        } else {
            user.getRoles().removeIf(role -> role.getName() == RoleName.ROLE_PREMIUM_USER);
        }

        if (request.admin() != null) {
            if (targetPublicId.equals(actorPublicId) && Boolean.FALSE.equals(request.admin())) {
                throw new IllegalArgumentException("Administrators cannot revoke their own ROLE_ADMIN.");
            }
            Role adminRole = roleRepository.findByName(RoleName.ROLE_ADMIN)
                    .orElseThrow(() -> new ResourceNotFoundException("ROLE_ADMIN is not seeded."));
            if (Boolean.TRUE.equals(request.admin())) {
                if (!user.hasRole(RoleName.ROLE_ADMIN)) {
                    user.getRoles().add(adminRole);
                }
            } else {
                user.getRoles().removeIf(role -> role.getName() == RoleName.ROLE_ADMIN);
            }
        }

        User saved = userRepository.save(user);
        auditService.record(
                "ADMIN_ROLE_UPDATED",
                AuditSeverity.WARN,
                actorPublicId,
                targetPublicId,
                null,
                null,
                "Updated roles for @" + saved.getUsername() + " (premium=" + request.premium()
                        + (request.admin() != null ? ", admin=" + request.admin() : "") + ")"
        );
        return AdminUserSummaryResponse.from(saved);
    }

    @Transactional
    public AdminUserSummaryResponse updateUserStatus(
            String targetPublicId, AdminUserStatusRequest request, String actorPublicId) {
        User user = userRepository.findByPublicId(targetPublicId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (targetPublicId.equals(actorPublicId) && Boolean.FALSE.equals(request.active())) {
            throw new IllegalArgumentException("Administrators cannot suspend their own account.");
        }

        user.setActive(Boolean.TRUE.equals(request.active()));
        if (Boolean.TRUE.equals(request.unlock())) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
        }
        if (!user.isActive()) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), OffsetDateTime.now());
        }

        User saved = userRepository.save(user);
        auditService.record(
                "ADMIN_ACCOUNT_STATUS_UPDATED",
                user.isActive() ? AuditSeverity.INFO : AuditSeverity.CRITICAL,
                actorPublicId,
                targetPublicId,
                null,
                null,
                "Account @" + saved.getUsername() + " active=" + saved.isActive()
                        + ", unlock=" + Boolean.TRUE.equals(request.unlock())
        );
        return AdminUserSummaryResponse.from(saved);
    }
}
