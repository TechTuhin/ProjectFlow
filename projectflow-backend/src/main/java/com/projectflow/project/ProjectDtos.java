package com.projectflow.project;

import com.projectflow.common.Enums.Priority;
import com.projectflow.common.Enums.ProjectRole;
import com.projectflow.common.Enums.ProjectStatus;
import jakarta.validation.constraints.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ProjectDtos {

    private ProjectDtos() {}

    @Data
    public static class CreateProjectRequest {
        @NotBlank(message = "Project name is required")
        @Size(max = 180)
        private String name;

        @NotBlank(message = "Project code is required")
        @Size(max = 32)
        @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "Code may only contain letters, numbers, dashes, and underscores")
        private String code;

        @Size(max = 4000)
        private String description;

        private UUID teamId;
        private ProjectStatus status = ProjectStatus.PLANNING;
        private Priority priority = Priority.MEDIUM;
        private LocalDate startDate;
        private LocalDate deadline;
    }

    @Data
    public static class UpdateProjectRequest {
        @NotBlank(message = "Project name is required")
        @Size(max = 180)
        private String name;

        @Size(max = 4000)
        private String description;

        private UUID teamId;
        private ProjectStatus status;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate deadline;

        @Min(0)
        @Max(100)
        private Integer progressPercent;
    }

    @Data
    public static class AddProjectMemberRequest {
        @NotNull(message = "User ID is required")
        private UUID userId;

        @NotNull(message = "Role is required")
        private ProjectRole role = ProjectRole.TEAM_MEMBER;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProjectMemberResponse {
        private UUID userId;
        private String fullName;
        private String email;
        private ProjectRole role;
        private Instant joinedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProjectResponse {
        private UUID id;
        private UUID organizationId;
        private UUID teamId;
        private String teamName;
        private String name;
        private String code;
        private String description;
        private ProjectStatus status;
        private Priority priority;
        private LocalDate startDate;
        private LocalDate deadline;
        private int progressPercent;
        private boolean archived;
        private long memberCount;
        private List<ProjectMemberResponse> members;
        private Instant createdAt;
        private Instant updatedAt;
    }
}
