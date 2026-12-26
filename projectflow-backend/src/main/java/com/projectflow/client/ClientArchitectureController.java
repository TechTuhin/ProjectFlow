package com.projectflow.client;

import com.projectflow.client.ClientArchitectureService.*;
import com.projectflow.common.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Client Portal Architecture", description = "First-time Super Admin client approvals, multi-org connections, and monthly project reports")
public class ClientArchitectureController {

    private final ClientArchitectureService service;

    // --- Super Admin: First-Time Client Access Approvals ---
    @GetMapping("/admin/super/client-approvals")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List all registered client profiles for Super Admin approval")
    public ApiResponse<List<ClientApprovalRow>> listClientApprovals() {
        return ApiResponse.ok(service.listClientApprovals());
    }

    @PostMapping("/admin/super/client-approvals/{profileId}/approve")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Approve a registered client account for portal access")
    public ApiResponse<ClientApprovalRow> approveClient(
            @PathVariable UUID profileId,
            @RequestBody(required = false) ReviewNoteRequest req) {
        return ApiResponse.ok("Client approved", service.reviewClientApproval(profileId, "APPROVED", req != null ? req.getNote() : null));
    }

    @PostMapping("/admin/super/client-approvals/{profileId}/reject")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Reject a registered client account")
    public ApiResponse<ClientApprovalRow> rejectClient(
            @PathVariable UUID profileId,
            @RequestBody(required = false) ReviewNoteRequest req) {
        return ApiResponse.ok("Client rejected", service.reviewClientApproval(profileId, "REJECTED", req != null ? req.getNote() : null));
    }

    // --- Client Portal: Approval Status, Multi-Org Connections & Monthly Reports ---
    @GetMapping("/client/approval-status")
    @Operation(summary = "Get authenticated client's Super Admin approval status and connection counts")
    public ApiResponse<ClientApprovalStatusResponse> myApprovalStatus() {
        return ApiResponse.ok(service.getMyApprovalStatus());
    }

    @GetMapping("/client/connections")
    @Operation(summary = "List all organization connections for the authenticated client")
    public ApiResponse<List<ClientConnectionRow>> myConnections() {
        return ApiResponse.ok(service.listMyConnections());
    }

    @PostMapping("/client/connections")
    @Operation(summary = "Request a connection to an active organization (requires Super Admin approval first)")
    public ResponseEntity<ApiResponse<ClientConnectionRow>> requestConnection(
            @Valid @RequestBody ClientConnectionRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Connection request submitted", service.requestConnection(req.getOrganizationId(), req.getNote())));
    }

    @GetMapping("/client/monthly-reports")
    @Operation(summary = "List published monthly reports for projects authorized to the authenticated client")
    public ApiResponse<List<MonthlyReportResponse>> myMonthlyReports() {
        return ApiResponse.ok(service.listMyMonthlyReports());
    }

    // --- Organization / PM: Publish Monthly Reports ---
    @GetMapping("/organizations/{orgId}/projects/{projectId}/monthly-reports")
    @Operation(summary = "List monthly reports for a project")
    public ApiResponse<List<MonthlyReportResponse>> listProjectReports(
            @PathVariable UUID orgId, @PathVariable UUID projectId) {
        return ApiResponse.ok(service.listProjectMonthlyReports(orgId, projectId));
    }

    @PostMapping("/organizations/{orgId}/projects/{projectId}/monthly-reports")
    @Operation(summary = "Publish or update a monthly project progress report")
    public ResponseEntity<ApiResponse<MonthlyReportResponse>> publishProjectReport(
            @PathVariable UUID orgId,
            @PathVariable UUID projectId,
            @Valid @RequestBody PublishMonthlyReportRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Monthly report published", service.publishMonthlyReport(orgId, projectId, req)));
    }
}
