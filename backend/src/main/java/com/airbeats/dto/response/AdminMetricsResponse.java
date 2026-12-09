package com.airbeats.dto.response;

public record AdminMetricsResponse(
        long totalUsers,
        long activeSubscriptions,
        long totalRevenueCents,
        long totalTracks,
        long totalPlaylists
) {}
