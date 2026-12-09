package com.airbeats.dto.request;

import jakarta.validation.constraints.NotNull;

public record AdminUserStatusRequest(
        @NotNull(message = "active flag is required")
        Boolean active,
        Boolean unlock
) {}
