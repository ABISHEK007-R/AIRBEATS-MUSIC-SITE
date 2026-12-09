package com.airbeats.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Default EmailService implementation. Logs dispatch metadata cleanly in dev
 * without leaking reset tokens in production logs.
 */
@Service
public class LoggingEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(LoggingEmailService.class);

    private final String activeProfile;

    public LoggingEmailService(@Value("${spring.profiles.active:dev}") String activeProfile) {
        this.activeProfile = activeProfile;
    }

    @Override
    public void sendPasswordResetEmail(String toEmail, String displayName, String resetLink) {
        if ("dev".equalsIgnoreCase(activeProfile)) {
            log.info("[DEV EMAIL] Password reset for {} <{}> -> {}", displayName, toEmail, resetLink);
        } else {
            log.info("Password reset email queued for recipient domain={}", extractDomain(toEmail));
        }
    }

    private String extractDomain(String email) {
        int idx = email.indexOf('@');
        return idx >= 0 ? email.substring(idx + 1) : "unknown";
    }
}
