package com.airbeats.dto.request;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @Size(min = 2, max = 100, message = "Display name must be between 2 and 100 characters")
        String displayName,

        @Size(max = 512, message = "Avatar URL must not exceed 512 characters")
        @Pattern(
                regexp = "^$|^https://.*$",
                message = "Avatar URL must use HTTPS"
        )
        String avatarUrl
) {}
