package com.projectflow.notification;

import com.projectflow.common.Enums.NotificationType;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import lombok.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;

    @Transactional
    public Notification notify(UUID organizationId, UUID recipientId, UUID actorId,
                               NotificationType type, String title, String message,
                               String referenceType, UUID referenceId) {
        Notification notification = Notification.builder()
                .organizationId(organizationId)
                .recipientId(recipientId)
                .actorId(actorId)
                .type(type)
                .title(title)
                .message(message)
                .referenceType(referenceType)
                .referenceId(referenceId)
                .build();
        return notificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> listMyNotifications(boolean unreadOnly, Pageable pageable) {
        UUID userId = SecurityUtils.currentUserId();
        Page<Notification> page = unreadOnly
                ? notificationRepository.findByRecipientIdAndReadFalseOrderByCreatedAtDesc(userId, pageable)
                : notificationRepository.findByRecipientIdOrderByCreatedAtDesc(userId, pageable);
        return PageResponse.from(page.map(NotificationResponse::from));
    }

    @Transactional(readOnly = true)
    public long unreadCount() {
        return notificationRepository.countByRecipientIdAndReadFalse(SecurityUtils.currentUserId());
    }

    @Transactional
    public NotificationResponse markRead(UUID id) {
        UUID userId = SecurityUtils.currentUserId();
        Notification n = notificationRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Notification not found"));
        if (!n.getRecipientId().equals(userId)) {
            throw ApiException.forbidden("Cannot access another user's notification");
        }
        if (!n.isRead()) {
            n.setRead(true);
            n.setReadAt(Instant.now());
            notificationRepository.save(n);
        }
        return NotificationResponse.from(n);
    }

    @Transactional
    public int markAllRead() {
        return notificationRepository.markAllReadForUser(SecurityUtils.currentUserId(), Instant.now());
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class NotificationResponse {
        private UUID id;
        private UUID organizationId;
        private UUID recipientId;
        private UUID actorId;
        private NotificationType type;
        private String title;
        private String message;
        private String referenceType;
        private UUID referenceId;
        private boolean read;
        private Instant readAt;
        private Instant createdAt;

        public static NotificationResponse from(Notification n) {
            return NotificationResponse.builder()
                    .id(n.getId())
                    .organizationId(n.getOrganizationId())
                    .recipientId(n.getRecipientId())
                    .actorId(n.getActorId())
                    .type(n.getType())
                    .title(n.getTitle())
                    .message(n.getMessage())
                    .referenceType(n.getReferenceType())
                    .referenceId(n.getReferenceId())
                    .read(n.isRead())
                    .readAt(n.getReadAt())
                    .createdAt(n.getCreatedAt())
                    .build();
        }
    }
}
