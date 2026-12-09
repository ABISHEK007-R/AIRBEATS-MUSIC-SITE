package com.airbeats.repository;

import com.airbeats.entity.PaymentStatus;
import com.airbeats.entity.PaymentTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, Long> {

    Optional<PaymentTransaction> findByIdempotencyKey(String idempotencyKey);

    Optional<PaymentTransaction> findByStripeEventId(String stripeEventId);

    Optional<PaymentTransaction> findByStripeCheckoutSessionId(String stripeCheckoutSessionId);

    List<PaymentTransaction> findByUserIdOrderByCreatedAtDesc(Long userId);

    @Query("SELECT COALESCE(SUM(p.amountCents), 0) FROM PaymentTransaction p WHERE p.status = :status")
    long sumAmountCentsByStatus(@Param("status") PaymentStatus status);
}
