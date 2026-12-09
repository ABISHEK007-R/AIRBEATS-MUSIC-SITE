package com.airbeats.repository;

import com.airbeats.entity.SubscriptionStatus;
import com.airbeats.entity.UserSubscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserSubscriptionRepository extends JpaRepository<UserSubscription, Long> {

    Optional<UserSubscription> findTopByUserIdOrderByCreatedAtDesc(Long userId);

    Optional<UserSubscription> findByStripeSubscriptionId(String stripeSubscriptionId);

    Optional<UserSubscription> findTopByStripeCustomerIdOrderByCreatedAtDesc(String stripeCustomerId);

    long countByStatus(SubscriptionStatus status);
}
