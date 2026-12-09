package com.airbeats.dto.response;

import com.airbeats.entity.RoleName;
import com.airbeats.entity.User;

import java.time.OffsetDateTime;
import java.util.List;

public record AdminUserSummaryResponse(
        String publicId,
        String username,
        String email,
        String displayName,
        boolean active,
        boolean locked,
        boolean premium,
        List<String> roles,
        OffsetDateTime lastLoginAt,
        OffsetDateTime createdAt
) {
    public static AdminUserSummaryResponse from(User user) {
        List<String> roles = user.getRoles().stream()
                .map(r -> r.getName().name())
                .sorted()
                .toList();
        return new AdminUserSummaryResponse(
                user.getPublicId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName(),
                user.isActive(),
                user.isLocked(),
                user.hasRole(RoleName.ROLE_PREMIUM_USER),
                roles,
                user.getLastLoginAt(),
                user.getCreatedAt()
        );
    }
}
