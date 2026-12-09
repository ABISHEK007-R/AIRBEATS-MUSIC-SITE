package com.airbeats.dto.response;

public record StreamAccessResponse(
        Long trackId,
        String title,
        String artistName,
        String streamUrl,
        int grantedQualityKbps,
        boolean adFree,
        boolean premiumOnly
) {}
