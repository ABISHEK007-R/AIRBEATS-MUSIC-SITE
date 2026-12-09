package com.airbeats.dto.response;

import com.airbeats.entity.UserSubscription;

import java.time.OffsetDateTime;

public record UserSubscriptionResponse(
        String planCode,
        String planName,
        String status,
        int maxAudioKbps,
        boolean adFree,
        boolean allowsOffline,
        boolean cancelAtPeriodEnd,
        OffsetDateTime currentPeriodStart,
        OffsetDateTime currentPeriodEnd
) {
    public static UserSubscriptionResponse from(UserSubscription sub) {
        return new UserSubscriptionResponse(
                sub.getPlan().getPlanCode(),
                sub.getPlan().getName(),
                sub.getStatus().name(),
                sub.getPlan().getMaxAudioKbps(),
                sub.getPlan().isAdFree(),
                sub.getPlan().isAllowsOffline(),
                sub.isCancelAtPeriodEnd(),
                sub.getCurrentPeriodStart(),
                sub.getCurrentPeriodEnd()
        );
    }

    public static UserSubscriptionResponse freeFallback() {
        return new UserSubscriptionResponse(
                "FREE",
                "AirBeats Free",
                "ACTIVE",
                128,
                false,
                false,
                false,
                null,
                null
        );
    }
}
