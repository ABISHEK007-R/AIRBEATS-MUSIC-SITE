package com.airbeats.controller;

import com.airbeats.dto.response.MessageResponse;
import com.airbeats.service.StripePaymentService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/webhooks")
public class WebhookController {

    private final StripePaymentService stripePaymentService;

    public WebhookController(StripePaymentService stripePaymentService) {
        this.stripePaymentService = stripePaymentService;
    }

    @PostMapping("/stripe")
    public ResponseEntity<MessageResponse> handleStripeWebhook(
            @RequestBody String payload,
            @RequestHeader("Stripe-Signature") String stripeSignature) {
        stripePaymentService.handleWebhook(payload, stripeSignature);
        return ResponseEntity.ok(new MessageResponse("Webhook processed"));
    }
}
