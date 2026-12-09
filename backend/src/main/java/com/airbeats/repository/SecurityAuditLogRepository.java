package com.airbeats.repository;

import com.airbeats.entity.AuditSeverity;
import com.airbeats.entity.SecurityAuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SecurityAuditLogRepository extends JpaRepository<SecurityAuditLog, Long> {

    Page<SecurityAuditLog> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<SecurityAuditLog> findBySeverityOrderByCreatedAtDesc(AuditSeverity severity, Pageable pageable);
}
