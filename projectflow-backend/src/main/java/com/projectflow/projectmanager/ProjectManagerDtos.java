package com.projectflow.projectmanager;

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

public final class ProjectManagerDtos {

    private ProjectManagerDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChartItem {
        private String name;
        private long value;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PmDashboardResponse {
        private long totalProjects;
        private long activeProjects;
        private long pendingRequests;
        private long projectsUnderReview;
        private long completedProjects;
        private long overdueProjects;
        private long pendingTaskReviews;
        private long delayedMilestones;
        private long unreadNotificationsCount;
        private List<ChartItem> projectsByStatus;
        private List<PmProjectSummary> recentProjects;
        private List<ProjectRequestResponse> pendingRequestItems;
        private List<PmTaskSummary> pendingReviews;
        private List<PmDeadlineItem> upcomingDeadlines;
        private List<TeamWorkloadItem> teamWorkload;
        private List<AuditLogResponse> recentActivities;
        private List<NotificationResponse> notifications;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PmProjectSummary {
        private UUID id;
        private UUID organizationId;
        private String name;
        private String code;
        private String description;
        private String objectives;
        private ProjectStatus status;
        private Priority priority;
        private BigDecimal budget;
        private LocalDate startDate;
        private LocalDate deadline;
        private int progressPercent;
        private UUID partnerOrganizationId;
        private String partnerOrganizationName;
        private UUID clientUserId;
        private String clientName;
        private long memberCount;
        private long taskCount;
        private long completedTaskCount;
        private long milestoneCount;
        private long completedMilestoneCount;
        private boolean overdue;
        private Instant updatedAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreatePmProjectRequest {
        @NotBlank(message = "Project name is required")
        @Size(max = 180)
        private String name;

        @NotBlank(message = "Project code is required")
        @Size(max = 32)
        private String code;

        private String description;
        private String objectives;
        private Priority priority;
        private BigDecimal budget;
        private LocalDate startDate;
        private LocalDate deadline;
        private UUID partnerOrganizationId;
        private UUID clientUserId;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdatePmProjectRequest {
        @NotBlank(message = "Project name is required")
        @Size(max = 180)
        private String name;

        private String description;
        private String objectives;
        private ProjectStatus status;
        private Priority priority;
        private BigDecimal budget;
        private LocalDate startDate;
        private LocalDate deadline;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateProjectRequestDto {
        @NotNull(message = "Request type is required")
        private ProjectRequestType requestType;

        private UUID recipientOrganizationId;
        private UUID recipientClientUserId;

        @NotBlank(message = "Title is required")
        @Size(max = 200)
        private String title;

        private String description;
        private String objectives;
        private Priority priority;
        private BigDecimal proposedBudget;
        private LocalDate proposedDeadline;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RequestActionDto {
        @Size(max = 2000)
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProjectRequestResponse {
        private UUID id;
        private ProjectRequestType requestType;
        private UUID senderOrganizationId;
        private String senderOrganizationName;
        private UUID senderUserId;
        private String senderUserName;
        private UUID recipientOrganizationId;
        private String recipientOrganizationName;
        private UUID recipientClientUserId;
        private String recipientClientName;
        private String title;
        private String description;
        private String objectives;
        private Priority priority;
        private BigDecimal proposedBudget;
        private LocalDate proposedDeadline;
        private ProjectRequestStatus status;
        private String reviewNote;
        private UUID createdProjectId;
        private Instant reviewedAt;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TeamWorkloadItem {
        private UUID userId;
        private String fullName;
        private String email;
        private String jobTitle;
        private OrgRole orgRole;
        private long assignedProjects;
        private long openTasks;
        private long inProgressTasks;
        private long blockedTasks;
        private long completedTasks;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AddProjectMemberDto {
        @NotNull
        private UUID userId;
        private ProjectRole role;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PmTaskSummary {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private String title;
        private String description;
        private TaskStatus status;
        private Priority priority;
        private UUID assigneeId;
        private String assigneeName;
        private LocalDate startDate;
        private LocalDate dueDate;
        private int progressPercent;
        private String blockerReason;
        private String submissionNote;
        private String revisionNote;
        private Instant submittedAt;
        private boolean overdue;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreatePmTaskRequest {
        @NotNull(message = "Project ID is required")
        private UUID projectId;

        @NotBlank(message = "Task title is required")
        @Size(max = 220)
        private String title;

        private String description;
        private UUID assigneeId;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate dueDate;
        private Double estimatedHours;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdatePmTaskRequest {
        @Size(max = 220)
        private String title;
        private String description;
        private UUID assigneeId;
        private Priority priority;
        private TaskStatus status;
        private LocalDate startDate;
        private LocalDate dueDate;
        private Integer progressPercent;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReviewDecisionRequest {
        @NotNull(message = "Review decision is required")
        private ReviewStatus decision;

        @Size(max = 2000)
        private String comment;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateMilestoneRequest {
        @NotBlank(message = "Milestone title is required")
        @Size(max = 200)
        private String title;
        private String description;
        private LocalDate dueDate;
        private UUID responsibleUserId;
        private Boolean mandatory;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateMilestoneRequest {
        private String title;
        private String description;
        private LocalDate dueDate;
        private UUID responsibleUserId;
        private Boolean mandatory;
        private MilestoneStatus status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MilestoneResponse {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private String title;
        private String description;
        private LocalDate dueDate;
        private UUID responsibleUserId;
        private String responsibleName;
        private boolean mandatory;
        private MilestoneStatus status;
        private boolean delayed;
        private Instant completedAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateDeliverableRequest {
        @NotBlank(message = "Deliverable title is required")
        @Size(max = 200)
        private String title;
        private String description;
        private UUID milestoneId;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubmitDeliverableRequest {
        @Size(max = 3000)
        private String submissionNote;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DeliverableResponse {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private UUID milestoneId;
        private String title;
        private String description;
        private String submissionNote;
        private ReviewStatus reviewStatus;
        private String submittedByName;
        private Instant submittedAt;
        private String reviewedByName;
        private Instant reviewedAt;
        private String reviewComment;
        private List<ReviewHistoryItem> reviews;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReviewHistoryItem {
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
    public static class PmDeadlineItem {
        private UUID id;
        private UUID projectId;
        private String projectName;
        private String title;
        private String kind; // PROJECT | TASK | MILESTONE
        private LocalDate date;
        private boolean overdue;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PmReportsResponse {
        private long totalProjects;
        private long activeProjects;
        private long completedProjects;
        private long delayedProjects;
        private long totalTasks;
        private long completedTasks;
        private int taskCompletionRate;
        private long totalMilestones;
        private long completedMilestones;
        private int milestoneCompletionRate;
        private long totalDeliverables;
        private long approvedDeliverables;
        private long pendingReviews;
        private List<TeamWorkloadItem> workload;
        private List<ChartItem> projectsByStatus;
        private List<ChartItem> tasksByStatus;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LookupOption {
        private UUID id;
        private String label;
        private String subtitle;
    }
}
