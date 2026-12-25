package com.projectflow.organization;

import com.projectflow.common.ApiResponse;
import com.projectflow.organization.AnnouncementService.AnnouncementRequest;
import com.projectflow.organization.AnnouncementService.AnnouncementResponse;
import com.projectflow.organization.DepartmentService.DepartmentRequest;
import com.projectflow.organization.DepartmentService.DepartmentResponse;
import com.projectflow.organization.OrgPermissionService.EffectivePermissions;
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
@RequiredArgsConstructor
@Tag(name = "Organization Structure & Governance", description = "Effective permissions, departments, and announcements")
public class OrganizationGovernanceController {

    private final OrgPermissionService permissionService;
    private final DepartmentService departmentService;
    private final AnnouncementService announcementService;

    @GetMapping("/organizations/{orgId}/permissions/me")
    @Operation(summary = "Resolve the authenticated user's effective role and permission codes within an organization")
    public ApiResponse<EffectivePermissions> myPermissions(@PathVariable UUID orgId) {
        return ApiResponse.ok(permissionService.getMyPermissions(orgId));
    }

    @GetMapping("/organizations/{orgId}/departments")
    @Operation(summary = "List departments in an organization")
    public ApiResponse<List<DepartmentResponse>> listDepartments(
            @PathVariable UUID orgId,
            @RequestParam(defaultValue = "false") boolean includeArchived) {
        return ApiResponse.ok(departmentService.listDepartments(orgId, includeArchived));
    }

    @PostMapping("/organizations/{orgId}/departments")
    @Operation(summary = "Create a department (ORGANIZATION_ADMIN only)")
    public ResponseEntity<ApiResponse<DepartmentResponse>> createDepartment(
            @PathVariable UUID orgId,
            @Valid @RequestBody DepartmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Department created", departmentService.createDepartment(orgId, request)));
    }

    @PutMapping("/departments/{departmentId}")
    @Operation(summary = "Update a department (ORGANIZATION_ADMIN only)")
    public ApiResponse<DepartmentResponse> updateDepartment(
            @PathVariable UUID departmentId,
            @Valid @RequestBody DepartmentRequest request) {
        return ApiResponse.ok("Department updated", departmentService.updateDepartment(departmentId, request));
    }

    @PatchMapping("/departments/{departmentId}/archive")
    @Operation(summary = "Archive or restore a department (ORGANIZATION_ADMIN only)")
    public ApiResponse<DepartmentResponse> archiveDepartment(
            @PathVariable UUID departmentId,
            @RequestParam(defaultValue = "true") boolean archived) {
        return ApiResponse.ok(archived ? "Department archived" : "Department restored",
                departmentService.setArchived(departmentId, archived));
    }

    @GetMapping("/organizations/{orgId}/announcements")
    @Operation(summary = "List active announcements in an organization")
    public ApiResponse<List<AnnouncementResponse>> listAnnouncements(@PathVariable UUID orgId) {
        return ApiResponse.ok(announcementService.listAnnouncements(orgId));
    }

    @PostMapping("/organizations/{orgId}/announcements")
    @Operation(summary = "Publish an organization announcement (ORGANIZATION_ADMIN only)")
    public ResponseEntity<ApiResponse<AnnouncementResponse>> createAnnouncement(
            @PathVariable UUID orgId,
            @Valid @RequestBody AnnouncementRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Announcement published", announcementService.createAnnouncement(orgId, request)));
    }

    @PatchMapping("/announcements/{announcementId}/archive")
    @Operation(summary = "Archive an organization announcement (ORGANIZATION_ADMIN only)")
    public ApiResponse<Void> archiveAnnouncement(@PathVariable UUID announcementId) {
        announcementService.archiveAnnouncement(announcementId);
        return ApiResponse.message("Announcement archived");
    }
}
