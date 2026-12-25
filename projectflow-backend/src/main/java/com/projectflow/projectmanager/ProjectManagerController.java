package com.projectflow.projectmanager;

import com.projectflow.common.ApiResponse;
import com.projectflow.common.Enums.ProjectStatus;
import com.projectflow.common.Enums.TaskStatus;
import com.projectflow.projectmanager.ProjectManagerDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/project-manager")
@RequiredArgsConstructor
@Tag(name = "Project Manager Dashboard", description = "Projects, external requests, milestones, deliverables, task reviews, team workload, and reports")
public class ProjectManagerController {

    private final ProjectManagerService pmService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get Project Manager dashboard overview metrics")
    public ApiResponse<PmDashboardResponse> dashboard(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.getDashboard(organizationId));
    }

    @GetMapping("/projects")
    @Operation(summary = "List projects managed inside an organization")
    public ApiResponse<List<PmProjectSummary>> listProjects(
            @RequestParam UUID organizationId,
            @RequestParam(required = false) ProjectStatus status,
            @RequestParam(required = false) String search) {
        return ApiResponse.ok(pmService.listProjects(organizationId, status, search));
    }

    @PostMapping("/projects")
    @Operation(summary = "Create a new project")
    public ResponseEntity<ApiResponse<PmProjectSummary>> createProject(
            @RequestParam UUID organizationId,
            @Valid @RequestBody CreatePmProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project created", pmService.createProject(organizationId, request)));
    }

    @GetMapping("/projects/{projectId}")
    public ApiResponse<PmProjectSummary> getProject(@PathVariable UUID projectId) {
        return ApiResponse.ok(pmService.getProject(projectId));
    }

    @PutMapping("/projects/{projectId}")
    public ApiResponse<PmProjectSummary> updateProject(
            @PathVariable UUID projectId,
            @Valid @RequestBody UpdatePmProjectRequest request) {
        return ApiResponse.ok("Project updated", pmService.updateProject(projectId, request));
    }

    // External Requests
    @GetMapping("/requests/sent")
    public ApiResponse<List<ProjectRequestResponse>> sentRequests(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.listSentRequests(organizationId));
    }

    @GetMapping("/requests/received")
    public ApiResponse<List<ProjectRequestResponse>> receivedRequests(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.listReceivedRequests(organizationId));
    }

    @PostMapping("/requests")
    public ResponseEntity<ApiResponse<ProjectRequestResponse>> sendRequest(
            @RequestParam UUID organizationId,
            @Valid @RequestBody CreateProjectRequestDto request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project request sent", pmService.sendRequest(organizationId, request)));
    }

    @PostMapping("/requests/{requestId}/accept")
    public ApiResponse<ProjectRequestResponse> acceptRequest(
            @PathVariable UUID requestId,
            @RequestBody(required = false) RequestActionDto request) {
        return ApiResponse.ok("Request accepted and project created", pmService.acceptRequest(requestId, request));
    }

    @PostMapping("/requests/{requestId}/reject")
    public ApiResponse<ProjectRequestResponse> rejectRequest(
            @PathVariable UUID requestId,
            @RequestBody(required = false) RequestActionDto request) {
        return ApiResponse.ok("Request rejected", pmService.rejectRequest(requestId, request));
    }

    @PostMapping("/requests/{requestId}/request-changes")
    public ApiResponse<ProjectRequestResponse> requestChanges(
            @PathVariable UUID requestId,
            @RequestBody(required = false) RequestActionDto request) {
        return ApiResponse.ok("Changes requested", pmService.requestChanges(requestId, request));
    }

    // Team
    @GetMapping("/team")
    public ApiResponse<List<TeamWorkloadItem>> team(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.listTeamWorkload(organizationId));
    }

    @PostMapping("/projects/{projectId}/members")
    public ApiResponse<Void> addMember(
            @PathVariable UUID projectId,
            @Valid @RequestBody AddProjectMemberDto request) {
        pmService.addProjectMember(projectId, request);
        return ApiResponse.message("Project member assigned");
    }

    @DeleteMapping("/projects/{projectId}/members/{userId}")
    public ApiResponse<Void> removeMember(@PathVariable UUID projectId, @PathVariable UUID userId) {
        pmService.removeProjectMember(projectId, userId);
        return ApiResponse.message("Project member removed");
    }

    // Tasks & Review
    @GetMapping("/tasks")
    public ApiResponse<List<PmTaskSummary>> tasks(
            @RequestParam UUID organizationId,
            @RequestParam(required = false) UUID projectId,
            @RequestParam(required = false) TaskStatus status) {
        return ApiResponse.ok(pmService.listTasks(organizationId, projectId, status));
    }

    @PostMapping("/tasks")
    public ResponseEntity<ApiResponse<PmTaskSummary>> createTask(@Valid @RequestBody CreatePmTaskRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Task created", pmService.createTask(request)));
    }

    @PatchMapping("/tasks/{taskId}")
    public ApiResponse<PmTaskSummary> updateTask(
            @PathVariable UUID taskId,
            @Valid @RequestBody UpdatePmTaskRequest request) {
        return ApiResponse.ok("Task updated", pmService.updateTask(taskId, request));
    }

    @PostMapping("/tasks/{taskId}/review")
    public ApiResponse<PmTaskSummary> reviewTask(
            @PathVariable UUID taskId,
            @Valid @RequestBody ReviewDecisionRequest request) {
        return ApiResponse.ok("Task review recorded", pmService.reviewTask(taskId, request));
    }

    // Milestones
    @GetMapping("/projects/{projectId}/milestones")
    public ApiResponse<List<MilestoneResponse>> listMilestones(@PathVariable UUID projectId) {
        return ApiResponse.ok(pmService.listMilestones(projectId));
    }

    @PostMapping("/projects/{projectId}/milestones")
    public ResponseEntity<ApiResponse<MilestoneResponse>> createMilestone(
            @PathVariable UUID projectId,
            @Valid @RequestBody CreateMilestoneRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Milestone created", pmService.createMilestone(projectId, request)));
    }

    @PatchMapping("/milestones/{milestoneId}")
    public ApiResponse<MilestoneResponse> updateMilestone(
            @PathVariable UUID milestoneId,
            @Valid @RequestBody UpdateMilestoneRequest request) {
        return ApiResponse.ok("Milestone updated", pmService.updateMilestone(milestoneId, request));
    }

    // Deliverables
    @GetMapping("/projects/{projectId}/deliverables")
    public ApiResponse<List<DeliverableResponse>> listDeliverables(@PathVariable UUID projectId) {
        return ApiResponse.ok(pmService.listDeliverables(projectId));
    }

    @PostMapping("/projects/{projectId}/deliverables")
    public ResponseEntity<ApiResponse<DeliverableResponse>> createDeliverable(
            @PathVariable UUID projectId,
            @Valid @RequestBody CreateDeliverableRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Deliverable created", pmService.createDeliverable(projectId, request)));
    }

    @PostMapping("/deliverables/{deliverableId}/submit")
    public ApiResponse<DeliverableResponse> submitDeliverable(
            @PathVariable UUID deliverableId,
            @RequestBody(required = false) SubmitDeliverableRequest request) {
        return ApiResponse.ok("Deliverable submitted", pmService.submitDeliverable(deliverableId, request));
    }

    @PostMapping("/deliverables/{deliverableId}/review")
    public ApiResponse<DeliverableResponse> reviewDeliverable(
            @PathVariable UUID deliverableId,
            @Valid @RequestBody ReviewDecisionRequest request) {
        return ApiResponse.ok("Deliverable reviewed", pmService.reviewDeliverable(deliverableId, request));
    }

    // Reports, Calendar & Lookups
    @GetMapping("/reports")
    public ApiResponse<PmReportsResponse> reports(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.getReports(organizationId));
    }

    @GetMapping("/calendar")
    public ApiResponse<List<PmDeadlineItem>> calendar(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.getCalendar(organizationId));
    }

    @GetMapping("/organizations/lookup")
    public ApiResponse<List<LookupOption>> partnerOrgs(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.lookupPartnerOrganizations(organizationId));
    }

    @GetMapping("/clients/lookup")
    public ApiResponse<List<LookupOption>> approvedClients(@RequestParam UUID organizationId) {
        return ApiResponse.ok(pmService.lookupApprovedClients(organizationId));
    }
}
