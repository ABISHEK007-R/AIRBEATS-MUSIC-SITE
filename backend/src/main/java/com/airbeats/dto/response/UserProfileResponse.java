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
        String primaryRole,
        boolean premium,
        boolean admin,
        boolean guest,
        OffsetDateTime createdAt
) {
    public static UserProfileResponse from(User user) {
        List<String> roleNames = user.getRoles().stream()
                .map(role -> role.getName().name())
                .sorted()
                .toList();
        boolean isAdmin = user.hasRole(RoleName.ROLE_ADMIN);
        boolean isPremium = user.hasRole(RoleName.ROLE_PREMIUM_USER) || isAdmin;
        String primaryRole = isAdmin
                ? RoleName.ROLE_ADMIN.name()
                : (isPremium ? RoleName.ROLE_PREMIUM_USER.name() : RoleName.ROLE_USER.name());

        return new UserProfileResponse(
                user.getPublicId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName(),
                user.getAvatarUrl(),
                roleNames,
                primaryRole,
                isPremium,
                isAdmin,
                user.isGuest(),
                user.getCreatedAt()
        );
    }
}
