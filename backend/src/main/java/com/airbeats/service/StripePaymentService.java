package com.airbeats.service;

import com.airbeats.dto.response.CheckoutSessionResponse;
import com.airbeats.dto.response.UserSubscriptionResponse;
import com.airbeats.entity.*;
import com.airbeats.exception.PaymentProcessingException;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.repository.PaymentTransactionRepository;
import com.airbeats.repository.SubscriptionPlanRepository;
import com.airbeats.repository.UserRepository;
import com.airbeats.security.UserPrincipal;
import com.stripe.Stripe;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Event;
import com.stripe.model.Invoice;
import com.stripe.model.StripeObject;
import com.stripe.model.Subscription;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.net.Webhook;
import com.stripe.param.checkout.SessionCreateParams;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
public class StripePaymentService {

    private static final Logger log = LoggerFactory.getLogger(StripePaymentService.class);

    private final SubscriptionPlanRepository planRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final UserRepository userRepository;
    private final SubscriptionService subscriptionService;

    private final String stripeSecretKey;
    private final String webhookSecret;
    private final String successUrl;
    private final String cancelUrl;

    public StripePaymentService(
            SubscriptionPlanRepository planRepository,
            PaymentTransactionRepository paymentTransactionRepository,
            UserRepository userRepository,
            SubscriptionService subscriptionService,
            @Value("${app.stripe.secret-key:}") String stripeSecretKey,
            @Value("${app.stripe.webhook-secret:}") String webhookSecret,
            @Value("${app.stripe.success-url}") String successUrl,
            @Value("${app.stripe.cancel-url}") String cancelUrl) {
        this.planRepository = planRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.userRepository = userRepository;
        this.subscriptionService = subscriptionService;
        this.stripeSecretKey = stripeSecretKey;
        this.webhookSecret = webhookSecret;
        this.successUrl = successUrl;
        this.cancelUrl = cancelUrl;
    }

    @PostConstruct
    void initStripe() {
        if (StringUtils.hasText(stripeSecretKey)) {
            Stripe.apiKey = stripeSecretKey;
        }
    }

    @Transactional
    public CheckoutSessionResponse createCheckoutSession(
            UserPrincipal principal, String planCode, String idempotencyKeyHeader) {

        if (!StringUtils.hasText(stripeSecretKey)) {
            throw new PaymentProcessingException("Stripe gateway is not configured on this server.");
        }

        SubscriptionPlan plan = planRepository.findByPlanCode(planCode.trim().toUpperCase())
                .filter(SubscriptionPlan::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription plan not found."));

        if (plan.getPriceCents() <= 0) {
            throw new IllegalArgumentException("Free plans do not require a Stripe checkout session.");
        }

        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (user.isGuest()) {
            throw new IllegalArgumentException(
                    "Please save your guest profile with an email and password before subscribing to Premium.");
        }

        String idempotencyKey = StringUtils.hasText(idempotencyKeyHeader)
                ? idempotencyKeyHeader.trim()
                : "chk_" + user.getPublicId() + "_" + UUID.randomUUID();

        Optional<PaymentTransaction> existing = paymentTransactionRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent() && existing.get().getStripeCheckoutSessionId() != null) {
            PaymentTransaction prev = existing.get();
            try {
                Session existingSession = Session.retrieve(prev.getStripeCheckoutSessionId());
                return new CheckoutSessionResponse(
                        prev.getPublicId(),
                        existingSession.getId(),
                        existingSession.getUrl(),
                        plan.getPlanCode(),
                        prev.getAmountCents(),
                        prev.getCurrency()
                );
            } catch (StripeException ex) {
                throw new PaymentProcessingException("Failed to retrieve existing checkout session.");
            }
        }

        PaymentTransaction tx = new PaymentTransaction();
        tx.setUser(user);
        tx.setPlan(plan);
        tx.setIdempotencyKey(idempotencyKey);
        tx.setAmountCents(plan.getPriceCents());
        tx.setCurrency(plan.getCurrency());
        tx.setStatus(PaymentStatus.PENDING);
        tx = paymentTransactionRepository.save(tx);

        try {
            SessionCreateParams.LineItem lineItem = buildLineItem(plan);
            SessionCreateParams params = SessionCreateParams.builder()
                    .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                    .setSuccessUrl(successUrl)
                    .setCancelUrl(cancelUrl)
                    .setCustomerEmail(user.getEmail())
                    .setClientReferenceId(user.getPublicId())
                    .putMetadata("userPublicId", user.getPublicId())
                    .putMetadata("planCode", plan.getPlanCode())
                    .putMetadata("paymentPublicId", tx.getPublicId())
                    .addLineItem(lineItem)
                    .build();

            RequestOptions requestOptions = RequestOptions.builder()
                    .setIdempotencyKey(idempotencyKey)
                    .build();

            Session session = Session.create(params, requestOptions);
            tx.setStripeCheckoutSessionId(session.getId());
            paymentTransactionRepository.save(tx);

            return new CheckoutSessionResponse(
                    tx.getPublicId(),
                    session.getId(),
                    session.getUrl(),
                    plan.getPlanCode(),
                    plan.getPriceCents(),
                    plan.getCurrency()
            );
        } catch (StripeException ex) {
            tx.setStatus(PaymentStatus.FAILED);
            tx.setFailureReason(truncate(ex.getMessage(), 500));
            paymentTransactionRepository.save(tx);
            throw new PaymentProcessingException("Unable to initialize Stripe checkout session.");
        }
    }

    @Transactional
    public void handleWebhook(String payload, String signatureHeader) {
        if (!StringUtils.hasText(webhookSecret)) {
            throw new PaymentProcessingException("Stripe webhook signing secret is not configured.");
        }

        final Event event;
        try {
            event = Webhook.constructEvent(payload, signatureHeader, webhookSecret);
        } catch (SignatureVerificationException ex) {
            throw new IllegalArgumentException("Invalid Stripe webhook signature.");
        }

        // Idempotency guard: ignore already-processed Stripe event IDs.
        if (paymentTransactionRepository.findByStripeEventId(event.getId()).isPresent()) {
            log.info("Ignoring duplicate Stripe webhook event {}", event.getId());
            return;
        }

        switch (event.getType()) {
            case "checkout.session.completed" -> processCheckoutCompleted(event);
            case "invoice.payment_failed" -> processPaymentFailed(event);
            case "customer.subscription.deleted" -> processSubscriptionDeleted(event);
            default -> log.debug("Unhandled Stripe event type: {}", event.getType());
        }
    }

    @Transactional(readOnly = true)
    public UserSubscriptionResponse verifyCheckoutSession(String sessionId, UserPrincipal principal) {
        PaymentTransaction tx = paymentTransactionRepository.findByStripeCheckoutSessionId(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Checkout session record not found."));

        if (!tx.getUser().getPublicId().equals(principal.getPublicId())) {
            throw new ResourceNotFoundException("Checkout session record not found.");
        }

        return subscriptionService.getCurrentSubscription(principal.getId());
    }

    private void processCheckoutCompleted(Event event) {
        Optional<StripeObject> obj = event.getDataObjectDeserializer().getObject();
        if (obj.isEmpty() || !(obj.get() instanceof Session session)) {
            return;
        }

        PaymentTransaction tx = paymentTransactionRepository
                .findByStripeCheckoutSessionId(session.getId())
                .orElse(null);
        if (tx == null) {
            log.warn("Received checkout.session.completed for unknown session {}", session.getId());
            return;
        }

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime periodEnd = "ANNUAL".equalsIgnoreCase(tx.getPlan().getBillingInterval())
                ? now.plusYears(1)
                : now.plusMonths(1);

        UserSubscription subscription = subscriptionService.activatePremiumSubscription(
                tx.getUser(),
                tx.getPlan(),
                session.getCustomer(),
                session.getSubscription(),
                now,
                periodEnd
        );

        tx.setSubscription(subscription);
        tx.setStripePaymentIntentId(session.getPaymentIntent());
        tx.setStripeEventId(event.getId());
        tx.setStatus(PaymentStatus.SUCCEEDED);
        tx.setPaidAt(now);
        paymentTransactionRepository.save(tx);
    }

    private void processPaymentFailed(Event event) {
        Optional<StripeObject> obj = event.getDataObjectDeserializer().getObject();
        if (obj.isEmpty() || !(obj.get() instanceof Invoice invoice)) {
            return;
        }
        log.warn("Stripe invoice payment failed for customer={} subscription={}",
                invoice.getCustomer(), invoice.getSubscription());
        if (invoice.getSubscription() != null) {
            subscriptionService.cancelByStripeSubscriptionId(invoice.getSubscription());
        }
    }

    private void processSubscriptionDeleted(Event event) {
        Optional<StripeObject> obj = event.getDataObjectDeserializer().getObject();
        if (obj.isEmpty() || !(obj.get() instanceof Subscription stripeSub)) {
            return;
        }
        subscriptionService.cancelByStripeSubscriptionId(stripeSub.getId());
    }

    private SessionCreateParams.LineItem buildLineItem(SubscriptionPlan plan) {
        String configuredPriceId = plan.getStripePriceId();
        if (StringUtils.hasText(configuredPriceId) && !configuredPriceId.startsWith("price_sandbox_")) {
            return SessionCreateParams.LineItem.builder()
                    .setQuantity(1L)
                    .setPrice(configuredPriceId)
                    .build();
        }

        SessionCreateParams.LineItem.PriceData.Recurring.Interval interval =
                "ANNUAL".equalsIgnoreCase(plan.getBillingInterval())
                        ? SessionCreateParams.LineItem.PriceData.Recurring.Interval.YEAR
                        : SessionCreateParams.LineItem.PriceData.Recurring.Interval.MONTH;

        return SessionCreateParams.LineItem.builder()
                .setQuantity(1L)
                .setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                        .setCurrency(plan.getCurrency().toLowerCase())
                        .setUnitAmount(plan.getPriceCents())
                        .setRecurring(SessionCreateParams.LineItem.PriceData.Recurring.builder()
                                .setInterval(interval)
                                .build())
                        .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder()
                                .setName(plan.getName())
                                .setDescription(plan.getDescription())
                                .build())
                        .build())
                .build();
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
