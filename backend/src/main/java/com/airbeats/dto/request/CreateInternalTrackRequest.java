package com.airbeats.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateInternalTrackRequest(
        @NotBlank(message = "Title is required")
        @Size(max = 255)
        String title,

        @NotBlank(message = "Artist name is required")
        @Size(max = 255)
        String artistName,

        @Size(max = 255)
        String albumName,

        @Size(max = 512)
        String albumArtUrl,

        @NotBlank(message = "Stream or preview URL is required")
        @Size(max = 512)
        String streamUrl,

        @NotNull(message = "Duration is required")
        @Min(value = 1000, message = "Duration must be at least 1000 ms")
        Integer durationMs,

        @Size(max = 100)
        String genre,

        boolean explicitContent,
        boolean premiumOnly
) {}
