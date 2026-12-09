package com.airbeats.repository;

import com.airbeats.entity.SubscriptionPlan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, Long> {

    Optional<SubscriptionPlan> findByPlanCode(String planCode);

    Optional<SubscriptionPlan> findByStripePriceId(String stripePriceId);

    List<SubscriptionPlan> findByActiveTrueOrderByPriceCentsAsc();
}
