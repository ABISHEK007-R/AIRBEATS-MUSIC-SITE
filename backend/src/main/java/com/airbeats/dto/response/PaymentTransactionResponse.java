package com.airbeats.dto.response;

import com.airbeats.entity.PaymentTransaction;

import java.time.OffsetDateTime;

public record PaymentTransactionResponse(
        String publicId,
        String planCode,
        String planName,
        long amountCents,
        String currency,
        String status,
        OffsetDateTime paidAt,
        OffsetDateTime createdAt
) {
    public static PaymentTransactionResponse from(PaymentTransaction tx) {
        return new PaymentTransactionResponse(
                tx.getPublicId(),
                tx.getPlan().getPlanCode(),
                tx.getPlan().getName(),
                tx.getAmountCents(),
                tx.getCurrency(),
                tx.getStatus().name(),
                tx.getPaidAt(),
                tx.getCreatedAt()
        );
    }
}
