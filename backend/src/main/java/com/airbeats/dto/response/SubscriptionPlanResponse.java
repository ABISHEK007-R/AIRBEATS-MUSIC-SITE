package com.airbeats.dto.response;

import com.airbeats.entity.SubscriptionPlan;

public record SubscriptionPlanResponse(
        String planCode,
        String name,
        String description,
        long priceCents,
        String currency,
        String billingInterval,
        int maxAudioKbps,
        boolean adFree,
        boolean allowsOffline
) {
    public static SubscriptionPlanResponse from(SubscriptionPlan plan) {
        return new SubscriptionPlanResponse(
                plan.getPlanCode(),
                plan.getName(),
                plan.getDescription(),
                plan.getPriceCents(),
                plan.getCurrency(),
                plan.getBillingInterval(),
                plan.getMaxAudioKbps(),
                plan.isAdFree(),
                plan.isAllowsOffline()
        );
    }
}
