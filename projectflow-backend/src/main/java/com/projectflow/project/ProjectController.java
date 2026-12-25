package com.projectflow.project;

import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.ApiResponse;
import com.projectflow.common.Enums.ProjectStatus;
import com.projectflow.common.PageResponse;
import com.projectflow.project.ProjectDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Projects", description = "Project lifecycle, members, archiving, and activity history")
public class ProjectController {

    private final ProjectService projectService;

    @GetMapping("/organizations/{orgId}/projects")
    @Operation(summary = "List projects in an organization with pagination and filtering")
    public ApiResponse<PageResponse<ProjectResponse>> list(
            @PathVariable UUID orgId,
            @RequestParam(required = false) ProjectStatus status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "false") boolean archived,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(projectService.listProjects(
                orgId, status, search, archived,
                PageRequest.of(page, Math.min(size, 100), Sort.by(Sort.Direction.DESC, "updatedAt"))));
    }

    @PostMapping("/organizations/{orgId}/projects")
    @Operation(summary = "Create a project in an organization")
    public ResponseEntity<ApiResponse<ProjectResponse>> create(
            @PathVariable UUID orgId,
            @Valid @RequestBody CreateProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project created", projectService.createProject(orgId, request)));
    }

    @GetMapping("/projects/{projectId}")
    @Operation(summary = "Get project details including members")
    public ApiResponse<ProjectResponse> get(@PathVariable UUID projectId) {
        return ApiResponse.ok(projectService.getProject(projectId));
    }

    @PutMapping("/projects/{projectId}")
    @Operation(summary = "Update project details")
    public ApiResponse<ProjectResponse> update(
            @PathVariable UUID projectId,
            @Valid @RequestBody UpdateProjectRequest request) {
        return ApiResponse.ok("Project updated", projectService.updateProject(projectId, request));
    }

    @PatchMapping("/projects/{projectId}/archive")
    @Operation(summary = "Archive or restore a project")
    public ApiResponse<ProjectResponse> archive(
            @PathVariable UUID projectId,
            @RequestParam(defaultValue = "true") boolean archived) {
        return ApiResponse.ok(archived ? "Project archived" : "Project restored",
                projectService.archiveProject(projectId, archived));
    }

    @PostMapping("/projects/{projectId}/members")
    @Operation(summary = "Add or update a member on a project")
    public ApiResponse<ProjectResponse> addMember(
            @PathVariable UUID projectId,
            @Valid @RequestBody AddProjectMemberRequest request) {
        return ApiResponse.ok("Project member saved", projectService.addMember(projectId, request));
    }

    @DeleteMapping("/projects/{projectId}/members/{userId}")
    @Operation(summary = "Remove a member from a project")
    public ApiResponse<ProjectResponse> removeMember(@PathVariable UUID projectId, @PathVariable UUID userId) {
        return ApiResponse.ok("Project member removed", projectService.removeMember(projectId, userId));
    }

    @GetMapping("/projects/{projectId}/history")
    @Operation(summary = "Get project activity history")
    public ApiResponse<List<AuditLogResponse>> history(@PathVariable UUID projectId) {
        return ApiResponse.ok(projectService.getProjectHistory(projectId));
    }
}
