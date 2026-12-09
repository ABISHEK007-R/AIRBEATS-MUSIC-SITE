package com.airbeats.dto.request;

import jakarta.validation.constraints.NotNull;

public record AdminTierUpdateRequest(
        @NotNull(message = "premium flag is required")
        Boolean premium,
        Boolean admin
) {}
