package com.airbeats.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreatePlaylistRequest(
        @NotBlank(message = "Playlist name is required")
        @Size(min = 1, max = 120, message = "Playlist name must be between 1 and 120 characters")
        String name,

        @Size(max = 500, message = "Description must not exceed 500 characters")
        String description,

        @Size(max = 512, message = "Cover image URL must not exceed 512 characters")
        @Pattern(regexp = "^$|^https://.*$", message = "Cover image URL must use HTTPS")
        String coverImageUrl,

        Boolean publicVisible
) {}
