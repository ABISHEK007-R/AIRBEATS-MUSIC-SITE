package com.airbeats.service;

import com.airbeats.dto.response.PaymentTransactionResponse;
import com.airbeats.dto.response.SubscriptionPlanResponse;
import com.airbeats.dto.response.UserSubscriptionResponse;
import com.airbeats.entity.*;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;

@Service
public class SubscriptionService {

    private final SubscriptionPlanRepository planRepository;
    private final UserSubscriptionRepository userSubscriptionRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;

    public SubscriptionService(
            SubscriptionPlanRepository planRepository,
            UserSubscriptionRepository userSubscriptionRepository,
            PaymentTransactionRepository paymentTransactionRepository,
            UserRepository userRepository,
            RoleRepository roleRepository) {
        this.planRepository = planRepository;
        this.userSubscriptionRepository = userSubscriptionRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
    }

    @Transactional(readOnly = true)
    public List<SubscriptionPlanResponse> listActivePlans() {
        return planRepository.findByActiveTrueOrderByPriceCentsAsc().stream()
                .map(SubscriptionPlanResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public UserSubscriptionResponse getCurrentSubscription(Long userId) {
        return userSubscriptionRepository.findTopByUserIdOrderByCreatedAtDesc(userId)
                .map(UserSubscriptionResponse::from)
                .orElseGet(UserSubscriptionResponse::freeFallback);
    }

    @Transactional(readOnly = true)
    public List<PaymentTransactionResponse> getUserPayments(Long userId) {
        return paymentTransactionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(PaymentTransactionResponse::from)
                .toList();
    }

    @Transactional
    public UserSubscription activatePremiumSubscription(
            User user,
            SubscriptionPlan plan,
            String stripeCustomerId,
            String stripeSubscriptionId,
            OffsetDateTime periodStart,
            OffsetDateTime periodEnd) {

        UserSubscription subscription = (stripeSubscriptionId != null)
                ? userSubscriptionRepository.findByStripeSubscriptionId(stripeSubscriptionId).orElseGet(UserSubscription::new)
                : new UserSubscription();

        subscription.setUser(user);
        subscription.setPlan(plan);
        subscription.setStripeCustomerId(stripeCustomerId);
        subscription.setStripeSubscriptionId(stripeSubscriptionId);
        subscription.setStatus(SubscriptionStatus.ACTIVE);
        subscription.setCurrentPeriodStart(periodStart != null ? periodStart : OffsetDateTime.now());
        subscription.setCurrentPeriodEnd(periodEnd != null ? periodEnd : OffsetDateTime.now().plusMonths(1));
        subscription.setCancelAtPeriodEnd(false);

        UserSubscription saved = userSubscriptionRepository.save(subscription);

        Role premiumRole = roleRepository.findByName(RoleName.ROLE_PREMIUM_USER)
                .orElseThrow(() -> new ResourceNotFoundException("ROLE_PREMIUM_USER is not seeded."));
        if (!user.hasRole(RoleName.ROLE_PREMIUM_USER)) {
            user.getRoles().add(premiumRole);
            userRepository.save(user);
        }

        return saved;
    }

    @Transactional
    public void cancelByStripeSubscriptionId(String stripeSubscriptionId) {
        userSubscriptionRepository.findByStripeSubscriptionId(stripeSubscriptionId)
                .ifPresent(subscription -> {
                    subscription.setStatus(SubscriptionStatus.CANCELED);
                    userSubscriptionRepository.save(subscription);

                    User user = subscription.getUser();
                    user.getRoles().removeIf(role -> role.getName() == RoleName.ROLE_PREMIUM_USER);
                    userRepository.save(user);
                });
    }
}
