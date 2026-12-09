package com.airbeats.config;

import com.airbeats.entity.*;
import com.airbeats.repository.RoleRepository;
import com.airbeats.repository.SubscriptionPlanRepository;
import com.airbeats.repository.UserRepository;
import com.airbeats.repository.UserSubscriptionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Set;

/**
 * Idempotently seeds initial test accounts (Admin, Free Listener, Premium Listener)
 * when app.seed.demo-users.enabled=true (enabled by default in the 'dev' profile only).
 */
@Component
@ConditionalOnProperty(name = "app.seed.demo-users.enabled", havingValue = "true")
public class DevUserSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevUserSeeder.class);

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final SubscriptionPlanRepository planRepository;
    private final UserSubscriptionRepository subscriptionRepository;
    private final PasswordEncoder passwordEncoder;

    public DevUserSeeder(
            UserRepository userRepository,
            RoleRepository roleRepository,
            SubscriptionPlanRepository planRepository,
            UserSubscriptionRepository subscriptionRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.planRepository = planRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Role userRole = roleRepository.findByName(RoleName.ROLE_USER)
                .orElseThrow(() -> new IllegalStateException("ROLE_USER must be seeded before DevUserSeeder runs."));
        Role premiumRole = roleRepository.findByName(RoleName.ROLE_PREMIUM_USER)
                .orElseThrow(() -> new IllegalStateException("ROLE_PREMIUM_USER must be seeded before DevUserSeeder runs."));
        Role adminRole = roleRepository.findByName(RoleName.ROLE_ADMIN)
                .orElseThrow(() -> new IllegalStateException("ROLE_ADMIN must be seeded before DevUserSeeder runs."));

        seedUserIfMissing(
                "airbeats_admin",
                "admin@airbeats.app",
                "AirBeats Admin",
                "Admin@AirBeats2026!",
                Set.of(userRole, adminRole)
        );

        seedUserIfMissing(
                "listener_free",
                "listener@airbeats.app",
                "Alex Listener",
                "Listener@AirBeats2026!",
                Set.of(userRole)
        );

        User premiumUser = seedUserIfMissing(
                "listener_pro",
                "premium@airbeats.app",
                "Maya Pro",
                "Premium@AirBeats2026!",
                Set.of(userRole, premiumRole)
        );

        ensureActivePremiumSubscription(premiumUser);
        log.warn("Demo test accounts verified/seeded (disable app.seed.demo-users.enabled in production).");
    }

    private User seedUserIfMissing(
            String username,
            String email,
            String displayName,
            String rawPassword,
            Set<Role> roles) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseGet(() -> {
                    User user = new User();
                    user.setUsername(username);
                    user.setEmail(email);
                    user.setDisplayName(displayName);
                    user.setPasswordHash(passwordEncoder.encode(rawPassword));
                    user.setActive(true);
                    user.setEmailVerified(true);
                    user.getRoles().addAll(roles);
                    return userRepository.save(user);
                });
    }

    private void ensureActivePremiumSubscription(User premiumUser) {
        if (subscriptionRepository.findTopByUserIdOrderByCreatedAtDesc(premiumUser.getId()).isPresent()) {
            return;
        }
        planRepository.findByPlanCode("PREMIUM_MONTHLY").ifPresent(plan -> {
            OffsetDateTime now = OffsetDateTime.now();
            UserSubscription sub = new UserSubscription();
            sub.setUser(premiumUser);
            sub.setPlan(plan);
            sub.setStatus(SubscriptionStatus.ACTIVE);
            sub.setCurrentPeriodStart(now);
            sub.setCurrentPeriodEnd(now.plusYears(1));
            sub.setCancelAtPeriodEnd(false);
            subscriptionRepository.save(sub);
        });
    }
}
