package com.airbeats.dto.response;

public record CheckoutSessionResponse(
        String paymentPublicId,
        String sessionId,
        String checkoutUrl,
        String planCode,
        long amountCents,
        String currency
) {}
