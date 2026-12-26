package com.projectflow.admin;

import com.projectflow.admin.AdminService.*;
import com.projectflow.admin.SuperAdminService.*;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.ApiResponse;
import com.projectflow.common.Enums.ProjectStatus;
import com.projectflow.common.PageResponse;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.UserDtos.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@RestController
@RequiredArgsConstructor
@Tag(name = "Dashboards & Admin", description = "Analytics, audit logs, organization admin, and super admin APIs")
public class AdminController {

    private final AdminService adminService;
    private final SuperAdminService superAdminService;

    @GetMapping("/organizations/{orgId}/dashboard")
    @Operation(summary = "Get dashboard analytics for an organization member")
    public ApiResponse<DashboardSummary> memberDashboard(@PathVariable UUID orgId) {
        return ApiResponse.ok(adminService.getUserDashboard(orgId));
    }

    @GetMapping("/organizations/{orgId}/overview")
    @Operation(summary = "Get organization overview analytics for ORGANIZATION_ADMIN or CEO")
    public ApiResponse<DashboardSummary> orgOverview(@PathVariable UUID orgId) {
        return ApiResponse.ok(adminService.getOrgAdminDashboard(orgId));
    }

    @GetMapping("/admin/org/{orgId}/dashboard")
    @Operation(summary = "Get organization admin / CEO analytics dashboard")
    public ApiResponse<DashboardSummary> orgDashboard(@PathVariable UUID orgId) {
        return ApiResponse.ok(adminService.getOrgAdminDashboard(orgId));
    }

    @GetMapping("/admin/org/{orgId}/audit-logs")
    @Operation(summary = "List audit logs for an organization")
    public ApiResponse<PageResponse<AuditLogResponse>> orgAuditLogs(
            @PathVariable UUID orgId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ApiResponse.ok(adminService.getOrgAuditLogs(orgId, PageRequest.of(page, Math.min(size, 100))));
    }

    @GetMapping("/admin/super/dashboard")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Get global super admin analytics dashboard")
    public ApiResponse<DashboardSummary> superDashboard() {
        return ApiResponse.ok(adminService.getSuperAdminDashboard());
    }

    @GetMapping("/admin/super/users")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List all users across platform")
    public ApiResponse<PageResponse<UserResponse>> listUsers(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ApiResponse.ok(adminService.listAllUsers(search, PageRequest.of(page, Math.min(size, 100))));
    }

    @PatchMapping("/admin/super/users/{userId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Update user active flag or global role")
    public ApiResponse<UserResponse> updateUser(
            @PathVariable UUID userId, @RequestBody UpdateUserAdminRequest request) {
        return ApiResponse.ok("User updated", adminService.updateUserStatus(userId, request.isActive(), request.getRole()));
    }

    @DeleteMapping("/admin/super/users/{userId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Permanently delete a registered non-Super-Admin user account from the portal")
    public ApiResponse<Void> deleteUser(@PathVariable UUID userId) {
        superAdminService.deleteUser(userId);
        return ApiResponse.message("User deleted from ProjectFlow");
    }

    @GetMapping("/admin/super/organizations")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List all organizations")
    public ApiResponse<List<OrgAdminRow>> listOrgs() {
        return ApiResponse.ok(adminService.listAllOrganizations());
    }

    @GetMapping("/admin/super/organizations/{orgId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Get complete organization details, CEO, members, projects, clients, reports, and activity logs")
    public ApiResponse<FullOrgDetailResponse> getOrgDetail(@PathVariable UUID orgId) {
        return ApiResponse.ok(superAdminService.getFullOrganizationDetail(orgId));
    }

    @GetMapping("/admin/super/analytics")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Get platform-wide analytics, growth trends, and status distributions")
    public ApiResponse<SuperAdminAnalyticsResponse> superAnalytics() {
        return ApiResponse.ok(superAdminService.getAnalytics());
    }

    @GetMapping("/admin/super/users/{userId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Get safe user account profile and organization memberships (no credentials/secrets)")
    public ApiResponse<SafeUserDetailResponse> getUserDetail(@PathVariable UUID userId) {
        return ApiResponse.ok(superAdminService.getUserDetail(userId));
    }

    @GetMapping("/admin/super/users/{userId}/photo")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Stream a user's uploaded profile photo for Super Admin inspection")
    public ResponseEntity<Resource> getUserPhoto(@PathVariable UUID userId) {
        UserPhotoPayload photo = superAdminService.getUserPhoto(userId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.contentType()))
                .cacheControl(CacheControl.maxAge(5, TimeUnit.MINUTES).cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .body(photo.resource());
    }

    @GetMapping("/admin/super/organization-requests")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List pending and suspended organization registration requests")
    public ApiResponse<List<OrgRequestRow>> listOrgRequests() {
        return ApiResponse.ok(superAdminService.listOrganizationRequests());
    }

    @PostMapping("/admin/super/organization-requests/{orgId}/approve")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Approve an organization registration request (never grants SUPER_ADMIN)")
    public ApiResponse<OrgRequestRow> approveOrgRequest(
            @PathVariable UUID orgId,
            @RequestBody(required = false) OrgRequestDecision decision) {
        return ApiResponse.ok("Organization approved",
                superAdminService.approveOrganizationRequest(orgId, decision != null ? decision.getNote() : null));
    }

    @PostMapping("/admin/super/organization-requests/{orgId}/reject")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Reject or suspend an organization registration request")
    public ApiResponse<OrgRequestRow> rejectOrgRequest(
            @PathVariable UUID orgId,
            @RequestBody(required = false) OrgRequestDecision decision) {
        return ApiResponse.ok("Organization rejected",
                superAdminService.rejectOrganizationRequest(orgId, decision != null ? decision.getNote() : null));
    }

    @GetMapping("/admin/super/projects")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List platform-wide project metadata (excludes confidential files and private discussions)")
    public ApiResponse<List<PlatformProjectRow>> listAllProjects(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) ProjectStatus status) {
        return ApiResponse.ok(superAdminService.listAllProjects(search, status));
    }

    @GetMapping("/admin/super/settings")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Get platform settings and non-secret integration statuses")
    public ApiResponse<PlatformSettingsResponse> getPlatformSettings() {
        return ApiResponse.ok(superAdminService.getPlatformSettings());
    }

    @PatchMapping("/admin/super/settings")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Update non-secret platform configuration settings")
    public ApiResponse<PlatformSettingsResponse> updatePlatformSettings(
            @RequestBody UpdatePlatformSettingsRequest request) {
        return ApiResponse.ok("Platform settings updated", superAdminService.updatePlatformSettings(request));
    }

    @PatchMapping("/admin/super/organizations/{orgId}/status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Enable or disable an organization")
    public ApiResponse<OrgAdminRow> toggleOrg(@PathVariable UUID orgId, @RequestParam boolean active) {
        return ApiResponse.ok("Organization status updated", adminService.toggleOrganizationStatus(orgId, active));
    }

    @GetMapping("/admin/super/audit-logs")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "List global platform audit logs")
    public ApiResponse<PageResponse<AuditLogResponse>> allAuditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ApiResponse.ok(adminService.getAllAuditLogs(PageRequest.of(page, Math.min(size, 100))));
    }

    @DeleteMapping("/admin/super/audit-logs")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Operation(summary = "Clear global audit logs and record an immutable ADMIN_AUDIT_LOGS_CLEARED entry")
    public ApiResponse<java.util.Map<String, Long>> clearAllAuditLogs(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        String ip = (forwarded != null && !forwarded.isBlank()) ? forwarded.split(",")[0].trim() : request.getRemoteAddr();
        long deleted = adminService.clearAllAuditLogs(SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(), ip);
        return ApiResponse.ok("Audit logs cleared", java.util.Map.of("deletedCount", deleted));
    }
}
