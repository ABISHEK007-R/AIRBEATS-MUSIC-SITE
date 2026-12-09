package com.airbeats.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CreateCheckoutRequest(
        @NotBlank(message = "Plan code is required")
        @Pattern(regexp = "^[A-Z0-9_]{2,50}$", message = "Invalid plan code format")
        String planCode
) {}
