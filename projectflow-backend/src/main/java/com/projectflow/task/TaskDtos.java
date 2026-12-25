package com.projectflow.task;

import com.projectflow.common.Enums.DependencyType;
import com.projectflow.common.Enums.Priority;
import com.projectflow.common.Enums.StorageProvider;
import com.projectflow.common.Enums.TaskStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class TaskDtos {

    private TaskDtos() {}

    @Data
    public static class CreateTaskRequest {
        @NotBlank(message = "Task title is required")
        @Size(max = 220)
        private String title;

        @Size(max = 8000)
        private String description;

        private TaskStatus status = TaskStatus.TODO;
        private Priority priority = Priority.MEDIUM;
        private UUID assigneeId;
        private LocalDate dueDate;
        private Double estimatedHours;
    }

    @Data
    public static class UpdateTaskRequest {
        @NotBlank(message = "Task title is required")
        @Size(max = 220)
        private String title;

        @Size(max = 8000)
        private String description;

        private TaskStatus status;
        private Priority priority;
        private UUID assigneeId;
        private LocalDate dueDate;
        private Double estimatedHours;
    }

    @Data
    public static class MoveTaskRequest {
        @NotNull(message = "Target status is required")
        private TaskStatus status;

        private int position;
    }

    @Data
    public static class SubtaskRequest {
        @NotBlank(message = "Subtask title is required")
        @Size(max = 220)
        private String title;

        private UUID assigneeId;
        private Boolean completed;
    }

    @Data
    public static class CommentRequest {
        @NotBlank(message = "Comment content cannot be empty")
        @Size(max = 4000)
        private String content;
    }

    @Data
    public static class DependencyRequest {
        @NotNull(message = "dependsOnTaskId is required")
        private UUID dependsOnTaskId;

        private DependencyType dependencyType = DependencyType.BLOCKS;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubtaskResponse {
        private UUID id;
        private UUID taskId;
        private String title;
        private boolean completed;
        private int position;
        private UUID assigneeId;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommentResponse {
        private UUID id;
        private UUID taskId;
        private UUID authorId;
        private String authorName;
        private String authorEmail;
        private String content;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AttachmentResponse {
        private UUID id;
        private UUID taskId;
        private UUID uploadedBy;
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
    public static class DependencyResponse {
        private UUID id;
        private UUID taskId;
        private UUID dependsOnTaskId;
        private String dependsOnTitle;
        private TaskStatus dependsOnStatus;
        private DependencyType dependencyType;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TaskResponse {
        private UUID id;
        private UUID organizationId;
        private UUID projectId;
        private String title;
        private String description;
        private TaskStatus status;
        private Priority priority;
        private int position;
        private UUID assigneeId;
        private String assigneeName;
        private UUID reporterId;
        private String reporterName;
        private LocalDate dueDate;
        private Double estimatedHours;
        private long subtaskCount;
        private long completedSubtaskCount;
        private List<SubtaskResponse> subtasks;
        private List<CommentResponse> comments;
        private List<AttachmentResponse> attachments;
        private List<DependencyResponse> dependencies;
        private Instant createdAt;
        private Instant updatedAt;
    }
}
