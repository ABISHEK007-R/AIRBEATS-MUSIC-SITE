package com.airbeats.controller;

import com.airbeats.dto.request.CreateCheckoutRequest;
import com.airbeats.dto.response.CheckoutSessionResponse;
import com.airbeats.dto.response.PaymentTransactionResponse;
import com.airbeats.dto.response.SubscriptionPlanResponse;
import com.airbeats.dto.response.UserSubscriptionResponse;
import com.airbeats.security.UserPrincipal;
import com.airbeats.service.StripePaymentService;
import com.airbeats.service.SubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    private final SubscriptionService subscriptionService;
    private final StripePaymentService stripePaymentService;

    public SubscriptionController(
            SubscriptionService subscriptionService,
            StripePaymentService stripePaymentService) {
        this.subscriptionService = subscriptionService;
        this.stripePaymentService = stripePaymentService;
    }

    @GetMapping("/plans")
    public ResponseEntity<List<SubscriptionPlanResponse>> listPlans() {
        return ResponseEntity.ok(subscriptionService.listActivePlans());
    }

    @GetMapping("/me")
    public ResponseEntity<UserSubscriptionResponse> mySubscription(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(subscriptionService.getCurrentSubscription(principal.getId()));
    }

    @PostMapping("/checkout")
    public ResponseEntity<CheckoutSessionResponse> createCheckout(
            @Valid @RequestBody CreateCheckoutRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(
                stripePaymentService.createCheckoutSession(principal, request.planCode(), idempotencyKey));
    }

    @GetMapping("/verify-session")
    public ResponseEntity<UserSubscriptionResponse> verifySession(
            @RequestParam("sessionId") String sessionId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(stripePaymentService.verifyCheckoutSession(sessionId, principal));
    }

    @GetMapping("/payments")
    public ResponseEntity<List<PaymentTransactionResponse>> myPayments(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(subscriptionService.getUserPayments(principal.getId()));
    }
}
