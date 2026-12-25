package com.projectflow.employee;

import com.projectflow.common.ApiResponse;
import com.projectflow.common.Enums.Priority;
import com.projectflow.common.Enums.TaskStatus;
import com.projectflow.common.PageResponse;
import com.projectflow.employee.EmployeeDtos.*;
import com.projectflow.notification.NotificationService;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.organization.EmployeeJoinRequestService;
import com.projectflow.organization.JoinRequestDtos.CreateJoinRequest;
import com.projectflow.organization.JoinRequestDtos.JoinRequestResponse;
import com.projectflow.organization.JoinRequestDtos.PublicOrganizationItem;
import com.projectflow.task.TaskDtos.AttachmentResponse;
import com.projectflow.task.TaskDtos.CommentRequest;
import com.projectflow.task.TaskDtos.CommentResponse;
import com.projectflow.task.TaskService.DownloadedAttachment;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/employee")
@RequiredArgsConstructor
@Tag(name = "Employee Dashboard", description = "Personalized employee workspace, assigned projects, task submission, calendar, files, performance, and profile")
public class EmployeeDashboardController {

    private final EmployeeDashboardService employeeService;
    private final NotificationService notificationService;
    private final EmployeeJoinRequestService joinRequestService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get authenticated employee dashboard summary")
    public ApiResponse<EmployeeDashboardResponse> dashboard(
            @RequestParam(required = false) UUID organizationId) {
        return ApiResponse.ok(employeeService.getDashboard(organizationId));
    }

    @GetMapping("/projects")
    @Operation(summary = "List projects assigned to the authenticated employee")
    public ApiResponse<List<EmployeeProjectSummary>> listProjects(
            @RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) String search) {
        return ApiResponse.ok(employeeService.listMyProjects(organizationId, search));
    }

    @GetMapping("/projects/{projectId}")
    @Operation(summary = "Get assigned project details including PM info, members, tasks, and authorized files")
    public ApiResponse<EmployeeProjectDetail> getProject(@PathVariable UUID projectId) {
        return ApiResponse.ok(employeeService.getMyProjectDetail(projectId));
    }

    @GetMapping("/tasks")
    @Operation(summary = "List tasks assigned to the authenticated employee")
    public ApiResponse<List<EmployeeTaskItem>> listTasks(
            @RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID projectId,
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) Priority priority,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String dueBucket) {
        return ApiResponse.ok(employeeService.listMyTasks(organizationId, projectId, status, priority, search, dueBucket));
    }

    @GetMapping("/tasks/{taskId}")
    @Operation(summary = "Get task details with comments and attachments")
    public ApiResponse<EmployeeTaskItem> getTask(@PathVariable UUID taskId) {
        return ApiResponse.ok(employeeService.getMyTaskDetail(taskId));
    }

    @PatchMapping("/tasks/{taskId}/status")
    @Operation(summary = "Update assigned task status, progress, or blocker reason")
    public ApiResponse<EmployeeTaskItem> updateTaskStatus(
            @PathVariable UUID taskId,
            @Valid @RequestBody UpdateTaskStatusRequest request) {
        return ApiResponse.ok("Task status updated", employeeService.updateTaskStatus(taskId, request));
    }

    @PostMapping("/tasks/{taskId}/submit")
    @Operation(summary = "Submit a completed deliverable for Project Manager review")
    public ApiResponse<EmployeeTaskItem> submitTask(
            @PathVariable UUID taskId,
            @Valid @RequestBody(required = false) SubmitTaskRequest request) {
        return ApiResponse.ok("Task submitted for review", employeeService.submitDeliverable(taskId, request));
    }

    @PostMapping("/tasks/{taskId}/comments")
    @Operation(summary = "Add a comment to an authorized task")
    public ResponseEntity<ApiResponse<CommentResponse>> addComment(
            @PathVariable UUID taskId,
            @Valid @RequestBody CommentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Comment posted", employeeService.addComment(taskId, request)));
    }

    @GetMapping("/calendar")
    @Operation(summary = "Get employee task calendar schedule")
    public ApiResponse<List<EmployeeCalendarItem>> calendar(
            @RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
        return ApiResponse.ok(employeeService.getCalendar(organizationId, start, end));
    }

    @GetMapping("/files")
    @Operation(summary = "List authorized files across assigned projects")
    public ApiResponse<List<EmployeeFileItem>> listFiles(
            @RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID projectId) {
        return ApiResponse.ok(employeeService.listAuthorizedFiles(organizationId, projectId));
    }

    @PostMapping(value = "/files/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload an authorized task attachment (validated type & size <= 10 MB)")
    public ResponseEntity<ApiResponse<AttachmentResponse>> uploadFile(
            @RequestParam UUID taskId,
            @RequestPart("file") MultipartFile file) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("File uploaded", employeeService.uploadFile(taskId, file)));
    }

    @GetMapping("/files/{taskId}/{attachmentId}/download")
    @Operation(summary = "Download an authorized project/task file")
    public ResponseEntity<Resource> downloadFile(
            @PathVariable UUID taskId,
            @PathVariable UUID attachmentId) {
        DownloadedAttachment dl = employeeService.downloadFile(taskId, attachmentId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(dl.meta().getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + dl.meta().getFileName() + "\"")
                .body(dl.resource());
    }

    @GetMapping("/performance")
    @Operation(summary = "Get factual employee task performance and participation history")
    public ApiResponse<EmployeePerformanceResponse> performance(
            @RequestParam(required = false) UUID organizationId) {
        return ApiResponse.ok(employeeService.getPerformance(organizationId));
    }

    @GetMapping("/notifications")
    @Operation(summary = "List notifications for the authenticated employee")
    public ApiResponse<PageResponse<NotificationResponse>> notifications(
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return ApiResponse.ok(notificationService.listMyNotifications(
                unreadOnly, PageRequest.of(page, Math.min(size, 100))));
    }

    @PatchMapping("/notifications/{id}/read")
    @Operation(summary = "Mark an employee notification as read")
    public ApiResponse<NotificationResponse> markNotificationRead(@PathVariable UUID id) {
        return ApiResponse.ok("Notification marked as read", notificationService.markRead(id));
    }

    @GetMapping("/profile")
    @Operation(summary = "Get authenticated employee profile")
    public ApiResponse<EmployeeProfileResponse> profile() {
        return ApiResponse.ok(employeeService.getProfile());
    }

    @PatchMapping("/profile")
    @Operation(summary = "Update safe employee profile fields (cannot change role, email, or organization)")
    public ApiResponse<EmployeeProfileResponse> updateProfile(
            @Valid @RequestBody UpdateEmployeeProfileRequest request) {
        return ApiResponse.ok("Profile updated", employeeService.updateProfile(request));
    }

    @GetMapping("/organizations")
    @Operation(summary = "Browse active public organizations to request membership as Employee, Project Manager, or Team Member")
    public ApiResponse<List<PublicOrganizationItem>> listOrganizations(
            @RequestParam(required = false) String search) {
        return ApiResponse.ok(joinRequestService.listOrganizationsForEmployee(search));
    }

    @GetMapping("/join-requests")
    @Operation(summary = "List join-organization requests submitted by the authenticated employee")
    public ApiResponse<List<JoinRequestResponse>> listMyJoinRequests() {
        return ApiResponse.ok(joinRequestService.listMyRequests());
    }

    @PostMapping("/join-requests")
    @Operation(summary = "Submit a request to join an organization as EMPLOYEE, PROJECT_MANAGER, or TEAM_MEMBER")
    public ResponseEntity<ApiResponse<JoinRequestResponse>> createJoinRequest(
            @Valid @RequestBody CreateJoinRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Join request submitted", joinRequestService.createRequest(request)));
    }

    @PostMapping("/join-requests/{requestId}/cancel")
    @Operation(summary = "Cancel a pending join-organization request")
    public ApiResponse<JoinRequestResponse> cancelJoinRequest(@PathVariable UUID requestId) {
        return ApiResponse.ok("Join request cancelled", joinRequestService.cancelRequest(requestId));
    }
}
