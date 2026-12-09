package com.airbeats.service;

/**
 * Abstraction for transactional email delivery (e.g., password reset links).
 * Swap with an SMTP / SES / SendGrid implementation in production without touching AuthService.
 */
public interface EmailService {

    void sendPasswordResetEmail(String toEmail, String displayName, String resetLink);
}
