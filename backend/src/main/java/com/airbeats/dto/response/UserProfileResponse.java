package com.airbeats.dto.response;

import com.airbeats.entity.RoleName;
import com.airbeats.entity.User;

import java.time.OffsetDateTime;
import java.util.List;

public record UserProfileResponse(
        String publicId,
        String username,
        String email,
        String displayName,
        String avatarUrl,
        List<String> roles,
        boolean premium,
        OffsetDateTime createdAt
) {
    public static UserProfileResponse from(User user) {
        List<String> roleNames = user.getRoles().stream()
                .map(role -> role.getName().name())
                .sorted()
                .toList();
        boolean isPremium = user.hasRole(RoleName.ROLE_PREMIUM_USER) || user.hasRole(RoleName.ROLE_ADMIN);
        return new UserProfileResponse(
                user.getPublicId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName(),
                user.getAvatarUrl(),
                roleNames,
                isPremium,
                user.getCreatedAt()
        );
    }
}
