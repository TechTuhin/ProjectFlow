package com.projectflow.audit;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    @Transactional
    public void log(UUID organizationId, UUID userId, String userEmail,
                    String action, String entityType, UUID entityId,
                    String details, String ipAddress) {
        AuditLog entry = AuditLog.builder()
                .organizationId(organizationId)
                .userId(userId)
                .userEmail(userEmail)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(details)
                .ipAddress(ipAddress)
                .build();
        auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogResponse> findByOrganization(UUID organizationId, Pageable pageable) {
        return auditLogRepository.findByOrganizationIdOrderByCreatedAtDesc(organizationId, pageable)
                .map(AuditLogResponse::from);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogResponse> findAll(Pageable pageable) {
        return auditLogRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(AuditLogResponse::from);
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> findEntityHistory(String entityType, UUID entityId) {
        return auditLogRepository.findTop50ByEntityTypeAndEntityIdOrderByCreatedAtDesc(entityType, entityId)
                .stream()
                .map(AuditLogResponse::from)
                .toList();
    }

    @Transactional
    public long clearAllLogs(UUID actorId, String actorEmail, String ipAddress) {
        long deleted = auditLogRepository.count();
        auditLogRepository.deleteAllInBatch();
        log(null, actorId, actorEmail,
                "ADMIN_AUDIT_LOGS_CLEARED", "AUDIT_LOG", null,
                "Cleared " + deleted + " audit log event(s)", ipAddress);
        return deleted;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuditLogResponse {
        private UUID id;
        private UUID organizationId;
        private UUID userId;
        private String userEmail;
        private String action;
        private String entityType;
        private UUID entityId;
        private String details;
        private String ipAddress;
        private Instant createdAt;

        public static AuditLogResponse from(AuditLog log) {
            return AuditLogResponse.builder()
                    .id(log.getId())
                    .organizationId(log.getOrganizationId())
                    .userId(log.getUserId())
                    .userEmail(log.getUserEmail())
                    .action(log.getAction())
                    .entityType(log.getEntityType())
                    .entityId(log.getEntityId())
                    .details(log.getDetails())
                    .ipAddress(log.getIpAddress())
                    .createdAt(log.getCreatedAt())
                    .build();
        }
    }
}
