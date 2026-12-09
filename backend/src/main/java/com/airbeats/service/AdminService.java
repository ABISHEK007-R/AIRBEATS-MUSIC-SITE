package com.airbeats.service;

import com.airbeats.dto.request.AdminTierUpdateRequest;
import com.airbeats.dto.request.AdminUserStatusRequest;
import com.airbeats.dto.response.AdminMetricsResponse;
import com.airbeats.dto.response.AdminUserSummaryResponse;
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

    public AdminService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserSubscriptionRepository subscriptionRepository,
            PaymentTransactionRepository paymentRepository,
            TrackRepository trackRepository,
            PlaylistRepository playlistRepository,
            RefreshTokenRepository refreshTokenRepository) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.paymentRepository = paymentRepository;
        this.trackRepository = trackRepository;
        this.playlistRepository = playlistRepository;
        this.refreshTokenRepository = refreshTokenRepository;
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

    @Transactional
    public AdminUserSummaryResponse updateUserTier(String publicId, AdminTierUpdateRequest request) {
        User user = userRepository.findByPublicId(publicId)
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

        return AdminUserSummaryResponse.from(userRepository.save(user));
    }

    @Transactional
    public AdminUserSummaryResponse updateUserStatus(String publicId, AdminUserStatusRequest request) {
        User user = userRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        user.setActive(Boolean.TRUE.equals(request.active()));
        if (Boolean.TRUE.equals(request.unlock())) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
        }
        if (!user.isActive()) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), OffsetDateTime.now());
        }

        return AdminUserSummaryResponse.from(userRepository.save(user));
    }
}
