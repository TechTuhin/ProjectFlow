package com.projectflow.task;

import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.ApiResponse;
import com.projectflow.task.TaskDtos.*;
import com.projectflow.task.TaskService.DownloadedAttachment;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Tasks", description = "Tasks, Kanban moves, subtasks, comments, attachments, and dependencies")
public class TaskController {

    private final TaskService taskService;

    @GetMapping("/projects/{projectId}/tasks")
    @Operation(summary = "List all tasks in a project ordered for Kanban board")
    public ApiResponse<List<TaskResponse>> listByProject(@PathVariable UUID projectId) {
        return ApiResponse.ok(taskService.listProjectTasks(projectId));
    }

    @GetMapping("/tasks/my")
    @Operation(summary = "List open tasks assigned to current user")
    public ApiResponse<List<TaskResponse>> myTasks() {
        return ApiResponse.ok(taskService.listMyAssignedTasks());
    }

    @PostMapping("/projects/{projectId}/tasks")
    @Operation(summary = "Create a task in a project")
    public ResponseEntity<ApiResponse<TaskResponse>> create(
            @PathVariable UUID projectId,
            @Valid @RequestBody CreateTaskRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Task created", taskService.createTask(projectId, request)));
    }

    @GetMapping("/tasks/{taskId}")
    @Operation(summary = "Get detailed task view")
    public ApiResponse<TaskResponse> get(@PathVariable UUID taskId) {
        return ApiResponse.ok(taskService.getTaskDetails(taskId));
    }

    @PutMapping("/tasks/{taskId}")
    @Operation(summary = "Update a task")
    public ApiResponse<TaskResponse> update(@PathVariable UUID taskId, @Valid @RequestBody UpdateTaskRequest request) {
        return ApiResponse.ok("Task updated", taskService.updateTask(taskId, request));
    }

    @PatchMapping("/tasks/{taskId}/move")
    @Operation(summary = "Move task across Kanban columns or reorder within a column")
    public ApiResponse<TaskResponse> move(@PathVariable UUID taskId, @Valid @RequestBody MoveTaskRequest request) {
        return ApiResponse.ok("Task moved", taskService.moveTask(taskId, request));
    }

    @DeleteMapping("/tasks/{taskId}")
    @Operation(summary = "Delete a task")
    public ApiResponse<Void> delete(@PathVariable UUID taskId) {
        taskService.deleteTask(taskId);
        return ApiResponse.message("Task deleted");
    }

    // Subtasks
    @PostMapping("/tasks/{taskId}/subtasks")
    public ResponseEntity<ApiResponse<SubtaskResponse>> addSubtask(
            @PathVariable UUID taskId, @Valid @RequestBody SubtaskRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Subtask added", taskService.addSubtask(taskId, request)));
    }

    @PutMapping("/tasks/{taskId}/subtasks/{subtaskId}")
    public ApiResponse<SubtaskResponse> updateSubtask(
            @PathVariable UUID taskId, @PathVariable UUID subtaskId, @Valid @RequestBody SubtaskRequest request) {
        return ApiResponse.ok("Subtask updated", taskService.updateSubtask(taskId, subtaskId, request));
    }

    @DeleteMapping("/tasks/{taskId}/subtasks/{subtaskId}")
    public ApiResponse<Void> deleteSubtask(@PathVariable UUID taskId, @PathVariable UUID subtaskId) {
        taskService.deleteSubtask(taskId, subtaskId);
        return ApiResponse.message("Subtask deleted");
    }

    // Comments
    @PostMapping("/tasks/{taskId}/comments")
    public ResponseEntity<ApiResponse<CommentResponse>> addComment(
            @PathVariable UUID taskId, @Valid @RequestBody CommentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Comment posted", taskService.addComment(taskId, request)));
    }

    // Attachments
    @PostMapping(value = "/tasks/{taskId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<AttachmentResponse>> uploadAttachment(
            @PathVariable UUID taskId, @RequestPart("file") MultipartFile file) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("File uploaded", taskService.uploadAttachment(taskId, file)));
    }

    @GetMapping("/tasks/{taskId}/attachments/{attachmentId}/download")
    public ResponseEntity<Resource> downloadAttachment(@PathVariable UUID taskId, @PathVariable UUID attachmentId) {
        DownloadedAttachment dl = taskService.downloadAttachment(taskId, attachmentId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(dl.meta().getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + dl.meta().getFileName() + "\"")
                .body(dl.resource());
    }

    @DeleteMapping("/tasks/{taskId}/attachments/{attachmentId}")
    public ApiResponse<Void> deleteAttachment(@PathVariable UUID taskId, @PathVariable UUID attachmentId) {
        taskService.deleteAttachment(taskId, attachmentId);
        return ApiResponse.message("Attachment deleted");
    }

    // Dependencies
    @PostMapping("/tasks/{taskId}/dependencies")
    public ResponseEntity<ApiResponse<DependencyResponse>> addDependency(
            @PathVariable UUID taskId, @Valid @RequestBody DependencyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Dependency added", taskService.addDependency(taskId, request)));
    }

    @DeleteMapping("/tasks/{taskId}/dependencies/{dependsOnTaskId}")
    public ApiResponse<Void> removeDependency(@PathVariable UUID taskId, @PathVariable UUID dependsOnTaskId) {
        taskService.removeDependency(taskId, dependsOnTaskId);
        return ApiResponse.message("Dependency removed");
    }

    @GetMapping("/tasks/{taskId}/history")
    public ApiResponse<List<AuditLogResponse>> history(@PathVariable UUID taskId) {
        return ApiResponse.ok(taskService.getTaskHistory(taskId));
    }
}
