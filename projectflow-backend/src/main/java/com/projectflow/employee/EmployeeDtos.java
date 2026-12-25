package com.projectflow.employee;

import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.task.TaskDtos.AttachmentResponse;
import com.projectflow.task.TaskDtos.CommentResponse;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class EmployeeDtos {

    private EmployeeDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StatusCountItem {
        private String name;
        private long value;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeDashboardResponse {
        private long totalAssignedProjects;
        private long totalAssignedTasks;
        private long pendingTasks;
        private long inProgressTasks;
        private long blockedTasks;
        private long submittedTasks;
        private long revisionRequiredTasks;
        private long completedTasks;
        private long upcomingDeadlinesCount;
        private long overdueTasksCount;
        private int averageProgressPercent;
        private long unreadNotificationsCount;
        private List<StatusCountItem> tasksByStatus;
        private List<EmployeeProjectSummary> recentProjects;
        private List<EmployeeTaskItem> todaysTasks;
        private List<EmployeeTaskItem> upcomingDeadlines;
        private List<AuditLogResponse> recentActivities;
        private List<NotificationResponse> teamNotifications;
        private List<EmployeeAnnouncementItem> announcements;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeAnnouncementItem {
        private UUID id;
        private String title;
        private String content;
        private String audience;
        private Instant publishedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeMemberInfo {
        private UUID userId;
        private String fullName;
        private String email;
        private String jobTitle;
        private ProjectRole projectRole;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeProjectSummary {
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
        private String projectManagerEmail;
        private long memberCount;
        private long myTaskCount;
        private long myCompletedTaskCount;
        private boolean overdue;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeProjectDetail {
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
        private String projectManagerEmail;
        private List<EmployeeMemberInfo> members;
        private List<EmployeeTaskItem> myTasks;
        private List<EmployeeFileItem> files;
        private long totalTasks;
        private long completedTasks;
        private boolean overdue;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeTaskItem {
        private UUID id;
        private UUID organizationId;
        private UUID projectId;
        private String projectName;
        private String projectCode;
        private String title;
        private String description;
        private TaskStatus status;
        private Priority priority;
        private UUID assigneeId;
        private String assigneeName;
        private UUID reporterId;
        private String assignedByName;
        private LocalDate startDate;
        private LocalDate dueDate;
        private int progressPercent;
        private Double estimatedHours;
        private String blockerReason;
        private String submissionNote;
        private String revisionNote;
        private Instant submittedAt;
        private Instant completedAt;
        private long attachmentCount;
        private long commentCount;
        private boolean overdue;
        private Instant createdAt;
        private Instant updatedAt;
        private List<CommentResponse> comments;
        private List<AttachmentResponse> attachments;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateTaskStatusRequest {
        @NotNull(message = "Status is required")
        private TaskStatus status;

        @Min(value = 0, message = "Progress must be between 0 and 100")
        @Max(value = 100, message = "Progress must be between 0 and 100")
        private Integer progressPercent;

        @Size(max = 2000, message = "Blocker reason must be under 2000 characters")
        private String blockerReason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubmitTaskRequest {
        @Size(max = 3000, message = "Submission note must be under 3000 characters")
        private String submissionNote;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeCalendarItem {
        private UUID taskId;
        private UUID projectId;
        private String projectName;
        private String title;
        private TaskStatus status;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate dueDate;
        private int progressPercent;
        private boolean overdue;
        private boolean completed;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeFileItem {
        private UUID id;
        private UUID taskId;
        private String taskTitle;
        private UUID projectId;
        private String projectName;
        private UUID uploadedBy;
        private String uploadedByName;
        private String fileName;
        private String contentType;
        private long fileSize;
        private StorageProvider storageProvider;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeePerformanceResponse {
        private long totalAssigned;
        private long completed;
        private long pending;
        private long inProgress;
        private long blocked;
        private long submitted;
        private long revisionRequired;
        private long overdue;
        private long completedOnTime;
        private long completedWithDeadline;
        private int onTimeCompletionRate;
        private int completionRate;
        private List<StatusCountItem> tasksByStatus;
        private List<EmployeeProjectSummary> projectHistory;
        private List<AuditLogResponse> recentActivity;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmployeeProfileResponse {
        private UUID id;
        private String email;
        private String fullName;
        private Role role;
        private String jobTitle;
        private String phoneNumber;
        private String country;
        private String department;
        private String themePreference;
        private boolean emailVerified;
        private String authProvider;
        private Instant lastLoginAt;
        private List<String> organizations;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateEmployeeProfileRequest {
        @Size(min = 2, max = 150, message = "Full name must be between 2 and 150 characters")
        private String fullName;

        @Size(max = 120, message = "Job title must be under 120 characters")
        private String jobTitle;

        @Size(max = 40, message = "Phone number must be under 40 characters")
        private String phoneNumber;

        @Size(max = 100, message = "Country must be under 100 characters")
        private String country;

        @Size(max = 120, message = "Department must be under 120 characters")
        private String department;

        @Size(max = 20, message = "Theme preference must be under 20 characters")
        private String themePreference;
    }
}
