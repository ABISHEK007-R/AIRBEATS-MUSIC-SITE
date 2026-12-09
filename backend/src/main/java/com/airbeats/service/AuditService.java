package com.airbeats.service;

import com.airbeats.dto.response.SecurityAuditLogResponse;
import com.airbeats.entity.AuditSeverity;
import com.airbeats.entity.SecurityAuditLog;
import com.airbeats.repository.SecurityAuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {

    private final SecurityAuditLogRepository auditLogRepository;

    public AuditService(SecurityAuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(
            String eventType,
            AuditSeverity severity,
            String actorPublicId,
            String targetPublicId,
            String ipAddress,
            String userAgent,
            String details) {
        SecurityAuditLog entry = new SecurityAuditLog();
        entry.setEventType(truncate(eventType, 60));
        entry.setSeverity(severity != null ? severity : AuditSeverity.INFO);
        entry.setActorPublicId(truncate(actorPublicId, 36));
        entry.setTargetPublicId(truncate(targetPublicId, 36));
        entry.setIpAddress(truncate(ipAddress, 45));
        entry.setUserAgent(truncate(userAgent, 255));
        entry.setDetails(truncate(details != null ? details : eventType, 500));
        auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public Page<SecurityAuditLogResponse> listLogs(AuditSeverity severity, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        Page<SecurityAuditLog> result = (severity == null)
                ? auditLogRepository.findAllByOrderByCreatedAtDesc(pageable)
                : auditLogRepository.findBySeverityOrderByCreatedAtDesc(severity, pageable);
        return result.map(SecurityAuditLogResponse::from);
    }

    private String truncate(String val, int maxLen) {
        if (val == null) return null;
        return val.length() <= maxLen ? val : val.substring(0, maxLen);
    }
}
