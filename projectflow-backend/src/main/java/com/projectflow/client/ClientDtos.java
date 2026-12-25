package com.projectflow.client;

import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.notification.NotificationService.NotificationResponse;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ClientDtos {

    private ClientDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientDashboardResponse {
        private long totalProjects;
        private long activeProjects;
        private long pendingRequests;
        private long receivedProposals;
        private long projectsUnderReview;
        private long completedProjects;
        private long unreadNotificationsCount;
        private List<ClientProjectSummary> recentProjects;
        private List<ClientRequestResponse> pendingProposalItems;
        private List<ClientDeliverableItem> recentDeliverables;
        private List<ClientMeetingItem> upcomingMeetings;
        private List<NotificationResponse> notifications;
        private List<AuditLogResponse> recentActivities;
    }

    /** Public safe organization directory projection — never leaks private emails/phones/employees. */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PublicOrganizationItem {
        private UUID id;
        private String name;
        private String slug;
        private String description;
        private String organizationType;
        private String country;
        private String city;
        private String website;
        private String logoUrl;
        private OrgVerificationStatus verificationStatus;
        private String myAccessStatus; // null | PENDING | APPROVED | REJECTED | REVOKED
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateClientProjectRequest {
        @NotNull(message = "Organization is required")
        private UUID organizationId;

        @NotBlank(message = "Project title is required")
        @Size(max = 200)
        private String title;

        private String description;
        private String category;
        private String expectedDeliverables;
        private String additionalRequirements;
        private Priority priority;
        private BigDecimal proposedBudget;
        private LocalDate expectedStartDate;
        private LocalDate proposedDeadline;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientDecisionDto {
        @Size(max = 2000)
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientRequestResponse {
        private UUID id;
        private ProjectRequestType requestType;
        private UUID organizationId;
        private String organizationName;
        private String title;
        private String description;
        private String category;
        private String expectedDeliverables;
        private Priority priority;
        private BigDecimal proposedBudget;
        private LocalDate expectedStartDate;
        private LocalDate proposedDeadline;
        private ProjectRequestStatus status;
        private String reviewNote;
        private UUID createdProjectId;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientProjectSummary {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private String name;
        private String code;
        private String description;
        private ProjectStatus status;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate deadline;
        private int progressPercent;
        private String projectManagerName;
        private long milestoneCount;
        private long completedMilestoneCount;
        private long deliverableCount;
        private long approvedDeliverableCount;
        private boolean overdue;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientMilestoneItem {
        private UUID id;
        private String title;
        private String description;
        private LocalDate dueDate;
        private MilestoneStatus status;
        private boolean mandatory;
        private Instant completedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientReviewHistoryItem {
        private UUID id;
        private String reviewerName;
        private ReviewStatus decision;
        private String comment;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientDeliverableItem {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private String title;
        private String description;
        private String submissionNote;
        private ReviewStatus reviewStatus;
        private Instant submittedAt;
        private Instant reviewedAt;
        private String reviewComment;
        private List<ClientReviewHistoryItem> reviews;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientProjectDetail {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private String name;
        private String code;
        private String description;
        private ProjectStatus status;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate deadline;
        private int progressPercent;
        private String projectManagerName;
        private List<ClientMilestoneItem> milestones;
        private List<ClientDeliverableItem> deliverables;
        private List<ClientFileItem> files;
        private boolean overdue;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientProgressResponse {
        private UUID projectId;
        private String projectName;
        private ProjectStatus status;
        private int progressPercent;
        private long totalMilestones;
        private long completedMilestones;
        private long totalDeliverables;
        private long approvedDeliverables;
        private LocalDate deadline;
        private boolean overdue;
        private List<ClientMilestoneItem> milestones;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientFileItem {
        private UUID id;
        private UUID taskId;
        private UUID projectId;
        private String projectName;
        private String fileName;
        private String contentType;
        private long fileSize;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientMeetingItem {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private String organizationName;
        private String title;
        private String description;
        private String meetingUrl;
        private Instant scheduledAt;
        private int durationMinutes;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientMessageItem {
        private UUID id;
        private UUID roomId;
        private String senderName;
        private String content;
        private Instant createdAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SendClientMessageRequest {
        @NotBlank(message = "Message content is required")
        @Size(max = 2000)
        private String content;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientProfileResponse {
        private UUID id;
        private String email;
        private String fullName;
        private Role role;
        private String phoneNumber;
        private String companyName;
        private String country;
        private String themePreference;
        private boolean emailVerified;
        private String authProvider;
        private Instant lastLoginAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateClientProfileRequest {
        @Size(min = 2, max = 150)
        private String fullName;
        @Size(max = 40)
        private String phoneNumber;
        @Size(max = 160)
        private String companyName;
        @Size(max = 100)
        private String country;
        @Size(max = 20)
        private String themePreference;
    }
}
