package com.projectflow.organization;

import com.projectflow.common.ApiResponse;
import com.projectflow.organization.JoinRequestDtos.JoinRequestResponse;
import com.projectflow.organization.JoinRequestDtos.ReviewJoinRequest;
import com.projectflow.organization.OrganizationDtos.*;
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
@RequestMapping("/organizations")
@RequiredArgsConstructor
@Tag(name = "Organizations & Teams", description = "Multi-tenant organization, member, and team management")
public class OrganizationController {

    private final OrganizationService organizationService;
    private final EmployeeJoinRequestService joinRequestService;

    @GetMapping
    @Operation(summary = "List organizations accessible to the current user")
    public ApiResponse<List<OrganizationResponse>> listOrganizations() {
        return ApiResponse.ok(organizationService.listMyOrganizations());
    }

    @PostMapping
    @Operation(summary = "Create a new organization")
    public ResponseEntity<ApiResponse<OrganizationResponse>> create(@Valid @RequestBody CreateOrganizationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Organization created", organizationService.createOrganization(request)));
    }

    @GetMapping("/{orgId}")
    @Operation(summary = "Get organization details")
    public ApiResponse<OrganizationResponse> get(@PathVariable UUID orgId) {
        return ApiResponse.ok(organizationService.getOrganization(orgId));
    }

    @PutMapping("/{orgId}")
    @Operation(summary = "Update organization details")
    public ApiResponse<OrganizationResponse> update(@PathVariable UUID orgId, @Valid @RequestBody UpdateOrganizationRequest request) {
        return ApiResponse.ok("Organization updated", organizationService.updateOrganization(orgId, request));
    }

    @GetMapping("/{orgId}/members")
    @Operation(summary = "List organization members")
    public ApiResponse<List<MemberResponse>> listMembers(@PathVariable UUID orgId) {
        return ApiResponse.ok(organizationService.listMembers(orgId));
    }

    @PostMapping("/{orgId}/members")
    @Operation(summary = "Add an existing user to the organization by email")
    public ResponseEntity<ApiResponse<MemberResponse>> inviteMember(
            @PathVariable UUID orgId,
            @Valid @RequestBody InviteMemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Member added", organizationService.inviteMember(orgId, request)));
    }

    @PatchMapping("/{orgId}/members/{userId}")
    @Operation(summary = "Update an organization member's role")
    public ApiResponse<MemberResponse> updateMemberRole(
            @PathVariable UUID orgId,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateMemberRoleRequest request) {
        return ApiResponse.ok("Member role updated", organizationService.updateMemberRole(orgId, userId, request));
    }

    @DeleteMapping("/{orgId}/members/{userId}")
    @Operation(summary = "Remove a member from the organization")
    public ApiResponse<Void> removeMember(@PathVariable UUID orgId, @PathVariable UUID userId) {
        organizationService.removeMember(orgId, userId);
        return ApiResponse.message("Member removed");
    }

    // Teams
    @GetMapping("/{orgId}/teams")
    @Operation(summary = "List teams in organization")
    public ApiResponse<List<TeamResponse>> listTeams(@PathVariable UUID orgId) {
        return ApiResponse.ok(organizationService.listTeams(orgId));
    }

    @PostMapping("/{orgId}/teams")
    @Operation(summary = "Create a team")
    public ResponseEntity<ApiResponse<TeamResponse>> createTeam(
            @PathVariable UUID orgId,
            @Valid @RequestBody CreateTeamRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Team created", organizationService.createTeam(orgId, request)));
    }

    @PutMapping("/{orgId}/teams/{teamId}")
    @Operation(summary = "Update a team")
    public ApiResponse<TeamResponse> updateTeam(
            @PathVariable UUID orgId,
            @PathVariable UUID teamId,
            @Valid @RequestBody CreateTeamRequest request) {
        return ApiResponse.ok("Team updated", organizationService.updateTeam(orgId, teamId, request));
    }

    @DeleteMapping("/{orgId}/teams/{teamId}")
    @Operation(summary = "Delete a team")
    public ApiResponse<Void> deleteTeam(@PathVariable UUID orgId, @PathVariable UUID teamId) {
        organizationService.deleteTeam(orgId, teamId);
        return ApiResponse.message("Team deleted");
    }

    @PostMapping("/{orgId}/teams/{teamId}/members")
    @Operation(summary = "Add member to team")
    public ApiResponse<TeamResponse> addTeamMember(
            @PathVariable UUID orgId,
            @PathVariable UUID teamId,
            @Valid @RequestBody TeamMemberRequest request) {
        return ApiResponse.ok("Member added to team", organizationService.addTeamMember(orgId, teamId, request.getUserId()));
    }

    @DeleteMapping("/{orgId}/teams/{teamId}/members/{userId}")
    @Operation(summary = "Remove member from team")
    public ApiResponse<TeamResponse> removeTeamMember(
            @PathVariable UUID orgId,
            @PathVariable UUID teamId,
            @PathVariable UUID userId) {
        return ApiResponse.ok("Member removed from team", organizationService.removeTeamMember(orgId, teamId, userId));
    }

    // Employee Join-Organization Requests
    @GetMapping("/{orgId}/join-requests")
    @Operation(summary = "List employee join requests for this organization (Organization Admin only)")
    public ApiResponse<List<JoinRequestResponse>> listJoinRequests(@PathVariable UUID orgId) {
        return ApiResponse.ok(joinRequestService.listOrgRequests(orgId));
    }

    @PostMapping("/{orgId}/join-requests/{requestId}/approve")
    @Operation(summary = "Approve an employee join request (optionally adjusting approved role)")
    public ApiResponse<JoinRequestResponse> approveJoinRequest(
            @PathVariable UUID orgId,
            @PathVariable UUID requestId,
            @Valid @RequestBody(required = false) ReviewJoinRequest request) {
        return ApiResponse.ok("Join request approved", joinRequestService.approveRequest(orgId, requestId, request));
    }

    @PostMapping("/{orgId}/join-requests/{requestId}/reject")
    @Operation(summary = "Reject an employee join request")
    public ApiResponse<JoinRequestResponse> rejectJoinRequest(
            @PathVariable UUID orgId,
            @PathVariable UUID requestId,
            @Valid @RequestBody(required = false) ReviewJoinRequest request) {
        return ApiResponse.ok("Join request rejected", joinRequestService.rejectRequest(orgId, requestId, request));
    }
}
