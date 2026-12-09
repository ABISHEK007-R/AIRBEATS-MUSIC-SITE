package com.airbeats.dto.response;

import com.airbeats.entity.SecurityAuditLog;

import java.time.OffsetDateTime;

public record SecurityAuditLogResponse(
        Long id,
        String eventType,
        String severity,
        String actorPublicId,
        String targetPublicId,
        String ipAddress,
        String details,
        OffsetDateTime createdAt
) {
    public static SecurityAuditLogResponse from(SecurityAuditLog log) {
        return new SecurityAuditLogResponse(
                log.getId(),
                log.getEventType(),
                log.getSeverity().name(),
                log.getActorPublicId(),
                log.getTargetPublicId(),
                log.getIpAddress(),
                log.getDetails(),
                log.getCreatedAt()
        );
    }
}
