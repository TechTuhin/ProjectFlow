package com.projectflow.client;

import com.projectflow.client.ClientDtos.*;
import com.projectflow.common.ApiResponse;
import com.projectflow.common.PageResponse;
import com.projectflow.notification.NotificationService;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.task.TaskService.DownloadedAttachment;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/client")
@RequiredArgsConstructor
@Tag(name = "Client Dashboard", description = "Organization discovery, client requests, proposals, linked projects, deliverable reviews, meetings, messages, and profile")
public class ClientDashboardController {

    private final ClientDashboardService clientService;
    private final NotificationService notificationService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get client dashboard overview metrics")
    public ApiResponse<ClientDashboardResponse> dashboard() {
        return ApiResponse.ok(clientService.getDashboard());
    }

    @GetMapping("/organizations")
    @Operation(summary = "Discover active public organizations (no private/employee data)")
    public ApiResponse<List<PublicOrganizationItem>> organizations(@RequestParam(required = false) String search) {
        return ApiResponse.ok(clientService.discoverOrganizations(search));
    }

    @GetMapping("/organizations/{organizationId}")
    public ApiResponse<PublicOrganizationItem> organizationProfile(@PathVariable UUID organizationId) {
        return ApiResponse.ok(clientService.getOrganizationProfile(organizationId));
    }

    // Requests
    @GetMapping("/requests")
    public ApiResponse<List<ClientRequestResponse>> listRequests() {
        return ApiResponse.ok(clientService.listMyRequests());
    }

    @PostMapping("/requests")
    public ResponseEntity<ApiResponse<ClientRequestResponse>> createRequest(
            @Valid @RequestBody CreateClientProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project request submitted", clientService.createRequest(request)));
    }

    @GetMapping("/requests/{requestId}")
    public ApiResponse<ClientRequestResponse> getRequest(@PathVariable UUID requestId) {
        return ApiResponse.ok(clientService.getMyRequest(requestId));
    }

    @PostMapping("/requests/{requestId}/cancel")
    public ApiResponse<ClientRequestResponse> cancelRequest(@PathVariable UUID requestId) {
        return ApiResponse.ok("Request cancelled", clientService.cancelRequest(requestId));
    }

    // Proposals
    @GetMapping("/proposals")
    public ApiResponse<List<ClientRequestResponse>> listProposals() {
        return ApiResponse.ok(clientService.listProposals());
    }

    @GetMapping("/proposals/{proposalId}")
    public ApiResponse<ClientRequestResponse> getProposal(@PathVariable UUID proposalId) {
        return ApiResponse.ok(clientService.getProposal(proposalId));
    }

    @PostMapping("/proposals/{proposalId}/accept")
    public ApiResponse<ClientRequestResponse> acceptProposal(
            @PathVariable UUID proposalId,
            @RequestBody(required = false) ClientDecisionDto dto) {
        return ApiResponse.ok("Proposal accepted", clientService.acceptProposal(proposalId, dto));
    }

    @PostMapping("/proposals/{proposalId}/reject")
    public ApiResponse<ClientRequestResponse> rejectProposal(
            @PathVariable UUID proposalId,
            @RequestBody(required = false) ClientDecisionDto dto) {
        return ApiResponse.ok("Proposal rejected", clientService.rejectProposal(proposalId, dto));
    }

    @PostMapping("/proposals/{proposalId}/request-changes")
    public ApiResponse<ClientRequestResponse> requestChanges(
            @PathVariable UUID proposalId,
            @RequestBody(required = false) ClientDecisionDto dto) {
        return ApiResponse.ok("Changes requested", clientService.requestProposalChanges(proposalId, dto));
    }

    // Projects & Progress
    @GetMapping("/projects")
    public ApiResponse<List<ClientProjectSummary>> listProjects() {
        return ApiResponse.ok(clientService.listProjects());
    }

    @GetMapping("/projects/{projectId}")
    public ApiResponse<ClientProjectDetail> getProject(@PathVariable UUID projectId) {
        return ApiResponse.ok(clientService.getProjectDetail(projectId));
    }

    @GetMapping("/projects/{projectId}/progress")
    public ApiResponse<ClientProgressResponse> projectProgress(@PathVariable UUID projectId) {
        return ApiResponse.ok(clientService.getProjectProgress(projectId));
    }

    // Deliverables
    @GetMapping("/deliverables")
    public ApiResponse<List<ClientDeliverableItem>> allDeliverables() {
        return ApiResponse.ok(clientService.listAllDeliverables());
    }

    @GetMapping("/projects/{projectId}/deliverables")
    public ApiResponse<List<ClientDeliverableItem>> projectDeliverables(@PathVariable UUID projectId) {
        return ApiResponse.ok(clientService.listProjectDeliverables(projectId));
    }

    @PostMapping("/deliverables/{deliverableId}/approve")
    public ApiResponse<ClientDeliverableItem> approveDeliverable(
            @PathVariable UUID deliverableId,
            @RequestBody(required = false) ClientDecisionDto dto) {
        return ApiResponse.ok("Deliverable approved", clientService.approveDeliverable(deliverableId, dto));
    }

    @PostMapping("/deliverables/{deliverableId}/request-revision")
    public ApiResponse<ClientDeliverableItem> requestRevision(
            @PathVariable UUID deliverableId,
            @RequestBody(required = false) ClientDecisionDto dto) {
        return ApiResponse.ok("Revision requested", clientService.requestDeliverableRevision(deliverableId, dto));
    }

    // Files, Meetings, Messages
    @GetMapping("/files")
    public ApiResponse<List<ClientFileItem>> files() {
        return ApiResponse.ok(clientService.listAuthorizedFiles());
    }

    @GetMapping("/files/{taskId}/{attachmentId}/download")
    public ResponseEntity<Resource> downloadFile(@PathVariable UUID taskId, @PathVariable UUID attachmentId) {
        DownloadedAttachment dl = clientService.downloadFile(taskId, attachmentId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(dl.meta().getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + dl.meta().getFileName() + "\"")
                .body(dl.resource());
    }

    @GetMapping("/meetings")
    public ApiResponse<List<ClientMeetingItem>> meetings() {
        return ApiResponse.ok(clientService.listMeetings());
    }

    @GetMapping("/projects/{projectId}/messages")
    public ApiResponse<List<ClientMessageItem>> projectMessages(@PathVariable UUID projectId) {
        return ApiResponse.ok(clientService.listProjectMessages(projectId));
    }

    @PostMapping("/projects/{projectId}/messages")
    public ResponseEntity<ApiResponse<ClientMessageItem>> sendMessage(
            @PathVariable UUID projectId,
            @Valid @RequestBody SendClientMessageRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Message sent", clientService.sendProjectMessage(projectId, request)));
    }

    // Notifications & Profile
    @GetMapping("/notifications")
    public ApiResponse<PageResponse<NotificationResponse>> notifications(
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return ApiResponse.ok(notificationService.listMyNotifications(
                unreadOnly, PageRequest.of(page, Math.min(size, 100))));
    }

    @PatchMapping("/notifications/{id}/read")
    public ApiResponse<NotificationResponse> markNotificationRead(@PathVariable UUID id) {
        return ApiResponse.ok("Notification marked as read", notificationService.markRead(id));
    }

    @GetMapping("/profile")
    public ApiResponse<ClientProfileResponse> profile() {
        return ApiResponse.ok(clientService.getProfile());
    }

    @PatchMapping("/profile")
    public ApiResponse<ClientProfileResponse> updateProfile(@Valid @RequestBody UpdateClientProfileRequest request) {
        return ApiResponse.ok("Profile updated", clientService.updateProfile(request));
    }
}
