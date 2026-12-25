package com.projectflow.task;

import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.OrganizationAccessService;
import com.projectflow.organization.OrganizationMember;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectService;
import com.projectflow.security.SecurityUtils;
import com.projectflow.storage.FileStorageService;
import com.projectflow.task.TaskDtos.*;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TaskService {

    private static final Pattern MENTION_PATTERN = Pattern.compile("@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})");

    private final TaskRepository taskRepository;
    private final SubtaskRepository subtaskRepository;
    private final TaskCommentRepository commentRepository;
    private final TaskAttachmentRepository attachmentRepository;
    private final TaskDependencyRepository dependencyRepository;
    private final ProjectService projectService;
    private final OrganizationAccessService orgAccessService;
    private final OrganizationMemberRepository orgMemberRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AuditService auditService;
    private final AppProperties appProperties;

    @Transactional(readOnly = true)
    public List<TaskResponse> listProjectTasks(UUID projectId) {
        projectService.findAndVerifyAccess(projectId);
        List<Task> tasks = taskRepository.findByProjectIdOrderByStatusAscPositionAscCreatedAtAsc(projectId);
        Map<UUID, User> users = loadUsersForTasks(tasks);
        return tasks.stream().map(t -> toSummaryResponse(t, users)).toList();
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> listMyAssignedTasks() {
        UUID userId = SecurityUtils.currentUserId();
        List<Task> tasks = taskRepository.findByAssigneeIdAndStatusNotOrderByDueDateAsc(userId, TaskStatus.DONE);
        Map<UUID, User> users = loadUsersForTasks(tasks);
        return tasks.stream().map(t -> toSummaryResponse(t, users)).toList();
    }

    @Transactional(readOnly = true)
    public TaskResponse getTaskDetails(UUID taskId) {
        Task task = findAndVerifyAccess(taskId);
        return toDetailedResponse(task);
    }

    @Transactional
    public TaskResponse createTask(UUID projectId, CreateTaskRequest request) {
        Project project = projectService.findAndVerifyAccess(projectId);
        TaskStatus status = request.getStatus() != null ? request.getStatus() : TaskStatus.TODO;
        int nextPos = (int) taskRepository.countByProjectIdAndStatus(projectId, status);

        if (request.getAssigneeId() != null && !orgAccessService.isMember(project.getOrganizationId(), request.getAssigneeId())) {
            throw ApiException.badRequest("Assignee must belong to the organization");
        }

        UUID actorId = SecurityUtils.currentUserId();
        Task task = Task.builder()
                .organizationId(project.getOrganizationId())
                .projectId(projectId)
                .title(request.getTitle().trim())
                .description(request.getDescription())
                .status(status)
                .priority(request.getPriority() != null ? request.getPriority() : Priority.MEDIUM)
                .position(nextPos)
                .assigneeId(request.getAssigneeId())
                .reporterId(actorId)
                .dueDate(request.getDueDate())
                .estimatedHours(request.getEstimatedHours())
                .build();
        task = taskRepository.save(task);

        recalculateProjectProgress(projectId);

        if (task.getAssigneeId() != null && !task.getAssigneeId().equals(actorId)) {
            notifyTaskAssigned(task, project, actorId);
        }

        auditService.log(project.getOrganizationId(), actorId, SecurityUtils.currentUser().getEmail(),
                "TASK_CREATED", "TASK", task.getId(), "Created task '" + task.getTitle() + "'", null);

        return toDetailedResponse(task);
    }

    @Transactional
    public TaskResponse updateTask(UUID taskId, UpdateTaskRequest request) {
        Task task = findAndVerifyAccess(taskId);
        Project project = projectService.findAndVerifyAccess(task.getProjectId());
        UUID previousAssignee = task.getAssigneeId();

        if (request.getAssigneeId() != null && !orgAccessService.isMember(task.getOrganizationId(), request.getAssigneeId())) {
            throw ApiException.badRequest("Assignee must belong to the organization");
        }

        task.setTitle(request.getTitle().trim());
        task.setDescription(request.getDescription());
        if (request.getStatus() != null) {
            task.setStatus(request.getStatus());
            if ((request.getStatus() == TaskStatus.DONE || request.getStatus() == TaskStatus.COMPLETED)
                    && task.getCompletedAt() == null) {
                task.setCompletedAt(java.time.Instant.now());
                task.setProgressPercent(100);
            }
        }
        if (request.getPriority() != null) task.setPriority(request.getPriority());
        task.setAssigneeId(request.getAssigneeId());
        task.setDueDate(request.getDueDate());
        task.setEstimatedHours(request.getEstimatedHours());
        task = taskRepository.save(task);

        recalculateProjectProgress(task.getProjectId());

        UUID actorId = SecurityUtils.currentUserId();
        if (task.getAssigneeId() != null
                && !task.getAssigneeId().equals(previousAssignee)
                && !task.getAssigneeId().equals(actorId)) {
            notifyTaskAssigned(task, project, actorId);
        }

        auditService.log(task.getOrganizationId(), actorId, SecurityUtils.currentUser().getEmail(),
                "TASK_UPDATED", "TASK", task.getId(),
                "Updated task '" + task.getTitle() + "' (status=" + task.getStatus() + ", priority=" + task.getPriority() + ")", null);

        return toDetailedResponse(task);
    }

    @Transactional
    public TaskResponse moveTask(UUID taskId, MoveTaskRequest request) {
        Task task = findAndVerifyAccess(taskId);
        TaskStatus oldStatus = task.getStatus();
        TaskStatus targetStatus = request.getStatus();
        int targetPos = Math.max(0, request.getPosition());

        List<Task> targetColumn = new ArrayList<>(
                taskRepository.findByProjectIdAndStatusOrderByPositionAscCreatedAtAsc(task.getProjectId(), targetStatus));
        targetColumn.removeIf(t -> t.getId().equals(task.getId()));

        int insertIndex = Math.min(targetPos, targetColumn.size());
        task.setStatus(targetStatus);
        targetColumn.add(insertIndex, task);

        for (int i = 0; i < targetColumn.size(); i++) {
            targetColumn.get(i).setPosition(i);
        }
        taskRepository.saveAll(targetColumn);

        if (oldStatus != targetStatus) {
            List<Task> oldColumn = taskRepository.findByProjectIdAndStatusOrderByPositionAscCreatedAtAsc(
                    task.getProjectId(), oldStatus);
            for (int i = 0; i < oldColumn.size(); i++) {
                oldColumn.get(i).setPosition(i);
            }
            taskRepository.saveAll(oldColumn);
            recalculateProjectProgress(task.getProjectId());
            auditService.log(task.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                    "TASK_MOVED", "TASK", task.getId(),
                    "Moved from " + oldStatus + " to " + targetStatus, null);
        }

        return toDetailedResponse(task);
    }

    @Transactional
    public void deleteTask(UUID taskId) {
        Task task = findAndVerifyAccess(taskId);
        projectService.findAndVerifyManagerAccess(task.getProjectId());
        UUID projectId = task.getProjectId();
        UUID orgId = task.getOrganizationId();
        String title = task.getTitle();

        // Delete stored attachment files
        attachmentRepository.findByTaskIdOrderByCreatedAtDesc(taskId)
                .forEach(a -> fileStorageService.delete(a.getStorageKey()));

        taskRepository.delete(task);
        recalculateProjectProgress(projectId);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "TASK_DELETED", "TASK", taskId, "Deleted task '" + title + "'", null);
    }

    // --- Subtasks ---

    @Transactional
    public SubtaskResponse addSubtask(UUID taskId, SubtaskRequest request) {
        Task task = findAndVerifyAccess(taskId);
        int pos = (int) subtaskRepository.countByTaskId(taskId);
        Subtask subtask = Subtask.builder()
                .taskId(taskId)
                .title(request.getTitle().trim())
                .completed(Boolean.TRUE.equals(request.getCompleted()))
                .position(pos)
                .assigneeId(request.getAssigneeId())
                .build();
        subtask = subtaskRepository.save(subtask);
        auditService.log(task.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "SUBTASK_ADDED", "TASK", taskId, "Added subtask '" + subtask.getTitle() + "'", null);
        return toSubtaskResponse(subtask);
    }

    @Transactional
    public SubtaskResponse updateSubtask(UUID taskId, UUID subtaskId, SubtaskRequest request) {
        findAndVerifyAccess(taskId);
        Subtask subtask = subtaskRepository.findById(subtaskId)
                .filter(s -> s.getTaskId().equals(taskId))
                .orElseThrow(() -> ApiException.notFound("Subtask not found"));
        subtask.setTitle(request.getTitle().trim());
        if (request.getCompleted() != null) subtask.setCompleted(request.getCompleted());
        subtask.setAssigneeId(request.getAssigneeId());
        return toSubtaskResponse(subtaskRepository.save(subtask));
    }

    @Transactional
    public void deleteSubtask(UUID taskId, UUID subtaskId) {
        findAndVerifyAccess(taskId);
        Subtask subtask = subtaskRepository.findById(subtaskId)
                .filter(s -> s.getTaskId().equals(taskId))
                .orElseThrow(() -> ApiException.notFound("Subtask not found"));
        subtaskRepository.delete(subtask);
    }

    // --- Comments + @mentions ---

    @Transactional
    public CommentResponse addComment(UUID taskId, CommentRequest request) {
        Task task = findAndVerifyAccess(taskId);
        UUID actorId = SecurityUtils.currentUserId();
        User actor = userRepository.findById(actorId).orElseThrow();

        TaskComment comment = TaskComment.builder()
                .taskId(taskId)
                .authorId(actorId)
                .content(request.getContent().trim())
                .build();
        comment = commentRepository.save(comment);

        handleMentions(task, actor, comment.getContent());

        auditService.log(task.getOrganizationId(), actorId, actor.getEmail(),
                "COMMENT_ADDED", "TASK", taskId, "Added a comment", null);

        return CommentResponse.builder()
                .id(comment.getId())
                .taskId(comment.getTaskId())
                .authorId(actorId)
                .authorName(actor.getFullName())
                .authorEmail(actor.getEmail())
                .content(comment.getContent())
                .createdAt(comment.getCreatedAt())
                .build();
    }

    // --- Attachments ---

    @Transactional
    public AttachmentResponse uploadAttachment(UUID taskId, MultipartFile file) {
        Task task = findAndVerifyAccess(taskId);
        String key = fileStorageService.store(file, "tasks/" + taskId);
        TaskAttachment attachment = TaskAttachment.builder()
                .taskId(taskId)
                .uploadedBy(SecurityUtils.currentUserId())
                .fileName(file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment")
                .contentType(file.getContentType() != null ? file.getContentType() : "application/octet-stream")
                .fileSize(file.getSize())
                .storageProvider(fileStorageService.getProvider())
                .storageKey(key)
                .build();
        attachment = attachmentRepository.save(attachment);
        auditService.log(task.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ATTACHMENT_UPLOADED", "TASK", taskId, "Uploaded file " + attachment.getFileName(), null);
        return toAttachmentResponse(attachment);
    }

    @Transactional(readOnly = true)
    public record DownloadedAttachment(TaskAttachment meta, Resource resource) {}

    @Transactional(readOnly = true)
    public DownloadedAttachment downloadAttachment(UUID taskId, UUID attachmentId) {
        findAndVerifyAccess(taskId);
        TaskAttachment attachment = attachmentRepository.findById(attachmentId)
                .filter(a -> a.getTaskId().equals(taskId))
                .orElseThrow(() -> ApiException.notFound("Attachment not found"));
        return new DownloadedAttachment(attachment, fileStorageService.load(attachment.getStorageKey()));
    }

    @Transactional
    public void deleteAttachment(UUID taskId, UUID attachmentId) {
        findAndVerifyAccess(taskId);
        TaskAttachment attachment = attachmentRepository.findById(attachmentId)
                .filter(a -> a.getTaskId().equals(taskId))
                .orElseThrow(() -> ApiException.notFound("Attachment not found"));
        fileStorageService.delete(attachment.getStorageKey());
        attachmentRepository.delete(attachment);
    }

    // --- Dependencies (with cycle detection) ---

    @Transactional
    public DependencyResponse addDependency(UUID taskId, DependencyRequest request) {
        Task task = findAndVerifyAccess(taskId);
        UUID depId = request.getDependsOnTaskId();
        if (taskId.equals(depId)) {
            throw ApiException.badRequest("A task cannot depend on itself");
        }
        Task depTask = findAndVerifyAccess(depId);
        if (!task.getOrganizationId().equals(depTask.getOrganizationId())) {
            throw ApiException.badRequest("Dependencies must belong to the same organization");
        }
        if (dependencyRepository.existsByTaskIdAndDependsOnTaskId(taskId, depId)) {
            throw ApiException.conflict("Dependency already exists");
        }
        if (createsCycle(taskId, depId)) {
            throw ApiException.badRequest("Adding this dependency would create a circular dependency");
        }

        TaskDependency dep = TaskDependency.builder()
                .taskId(taskId)
                .dependsOnTaskId(depId)
                .dependencyType(request.getDependencyType() != null ? request.getDependencyType() : DependencyType.BLOCKS)
                .build();
        dep = dependencyRepository.save(dep);
        return DependencyResponse.builder()
                .id(dep.getId())
                .taskId(taskId)
                .dependsOnTaskId(depId)
                .dependsOnTitle(depTask.getTitle())
                .dependsOnStatus(depTask.getStatus())
                .dependencyType(dep.getDependencyType())
                .build();
    }

    @Transactional
    public void removeDependency(UUID taskId, UUID dependsOnTaskId) {
        findAndVerifyAccess(taskId);
        dependencyRepository.deleteByTaskIdAndDependsOnTaskId(taskId, dependsOnTaskId);
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> getTaskHistory(UUID taskId) {
        findAndVerifyAccess(taskId);
        return auditService.findEntityHistory("TASK", taskId);
    }

    @Transactional(readOnly = true)
    public Task findAndVerifyAccess(UUID taskId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        orgAccessService.requireMembership(task.getOrganizationId());
        return task;
    }

    private boolean createsCycle(UUID sourceTaskId, UUID candidateDependsOnId) {
        Set<UUID> visited = new HashSet<>();
        Deque<UUID> stack = new ArrayDeque<>();
        stack.push(candidateDependsOnId);
        while (!stack.isEmpty()) {
            UUID current = stack.pop();
            if (current.equals(sourceTaskId)) return true;
            if (!visited.add(current)) continue;
            dependencyRepository.findByTaskId(current)
                    .forEach(d -> stack.push(d.getDependsOnTaskId()));
        }
        return false;
    }

    private void recalculateProjectProgress(UUID projectId) {
        long total = taskRepository.countByProjectId(projectId);
        if (total == 0) {
            projectService.updateProgress(projectId, 0);
            return;
        }
        long done = taskRepository.countByProjectIdAndStatusIn(projectId, List.of(TaskStatus.DONE, TaskStatus.COMPLETED));
        int pct = (int) Math.round((done * 100.0) / total);
        projectService.updateProgress(projectId, pct);
    }

    private void notifyTaskAssigned(Task task, Project project, UUID actorId) {
        userRepository.findById(task.getAssigneeId()).ifPresent(assignee -> {
            String link = appProperties.getFrontendUrl() + "/tasks/" + task.getId();
            notificationService.notify(task.getOrganizationId(), assignee.getId(), actorId,
                    NotificationType.TASK_ASSIGNED,
                    "Assigned: " + task.getTitle(),
                    "You were assigned to '" + task.getTitle() + "' in " + project.getName(),
                    "TASK", task.getId());
            emailService.sendTaskAssignedEmail(assignee.getEmail(), assignee.getFullName(),
                    task.getTitle(), project.getName(), link);
        });
    }

    private void handleMentions(Task task, User actor, String content) {
        Matcher matcher = MENTION_PATTERN.matcher(content);
        Set<String> emails = new HashSet<>();
        while (matcher.find()) {
            emails.add(matcher.group(1).toLowerCase());
        }
        if (emails.isEmpty()) return;

        Set<UUID> orgUserIds = orgMemberRepository.findByOrganizationId(task.getOrganizationId())
                .stream().map(OrganizationMember::getUserId).collect(Collectors.toSet());
        String link = appProperties.getFrontendUrl() + "/tasks/" + task.getId();

        for (String email : emails) {
            userRepository.findByEmailIgnoreCase(email).ifPresent(target -> {
                if (orgUserIds.contains(target.getId()) && !target.getId().equals(actor.getId())) {
                    notificationService.notify(task.getOrganizationId(), target.getId(), actor.getId(),
                            NotificationType.MENTION,
                            actor.getFullName() + " mentioned you",
                            "Mentioned in task '" + task.getTitle() + "'",
                            "TASK", task.getId());
                    emailService.sendMentionEmail(target.getEmail(), target.getFullName(),
                            actor.getFullName(), content, link);
                }
            });
        }
    }

    private Map<UUID, User> loadUsersForTasks(List<Task> tasks) {
        Set<UUID> ids = new HashSet<>();
        for (Task t : tasks) {
            if (t.getAssigneeId() != null) ids.add(t.getAssigneeId());
            if (t.getReporterId() != null) ids.add(t.getReporterId());
        }
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private TaskResponse toSummaryResponse(Task t, Map<UUID, User> users) {
        User assignee = t.getAssigneeId() != null ? users.get(t.getAssigneeId()) : null;
        User reporter = t.getReporterId() != null ? users.get(t.getReporterId()) : null;
        return TaskResponse.builder()
                .id(t.getId())
                .organizationId(t.getOrganizationId())
                .projectId(t.getProjectId())
                .title(t.getTitle())
                .description(t.getDescription())
                .status(t.getStatus())
                .priority(t.getPriority())
                .position(t.getPosition())
                .assigneeId(t.getAssigneeId())
                .assigneeName(assignee != null ? assignee.getFullName() : null)
                .reporterId(t.getReporterId())
                .reporterName(reporter != null ? reporter.getFullName() : null)
                .dueDate(t.getDueDate())
                .estimatedHours(t.getEstimatedHours())
                .subtaskCount(subtaskRepository.countByTaskId(t.getId()))
                .completedSubtaskCount(subtaskRepository.countByTaskIdAndCompletedTrue(t.getId()))
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .build();
    }

    private TaskResponse toDetailedResponse(Task t) {
        Map<UUID, User> users = loadUsersForTasks(List.of(t));
        TaskResponse response = toSummaryResponse(t, users);

        List<SubtaskResponse> subtasks = subtaskRepository.findByTaskIdOrderByPositionAscCreatedAtAsc(t.getId())
                .stream().map(this::toSubtaskResponse).toList();

        List<TaskComment> rawComments = commentRepository.findByTaskIdOrderByCreatedAtAsc(t.getId());
        Map<UUID, User> commentAuthors = userRepository.findAllById(
                        rawComments.stream().map(TaskComment::getAuthorId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        List<CommentResponse> comments = rawComments.stream().map(c -> {
            User a = c.getAuthorId() != null ? commentAuthors.get(c.getAuthorId()) : null;
            return CommentResponse.builder()
                    .id(c.getId())
                    .taskId(c.getTaskId())
                    .authorId(c.getAuthorId())
                    .authorName(a != null ? a.getFullName() : "Unknown")
                    .authorEmail(a != null ? a.getEmail() : "")
                    .content(c.getContent())
                    .createdAt(c.getCreatedAt())
                    .build();
        }).toList();

        List<AttachmentResponse> attachments = attachmentRepository.findByTaskIdOrderByCreatedAtDesc(t.getId())
                .stream().map(this::toAttachmentResponse).toList();

        List<TaskDependency> rawDeps = dependencyRepository.findByTaskId(t.getId());
        Map<UUID, Task> depTasks = taskRepository.findAllById(
                        rawDeps.stream().map(TaskDependency::getDependsOnTaskId).toList())
                .stream().collect(Collectors.toMap(Task::getId, Function.identity()));
        List<DependencyResponse> deps = rawDeps.stream().map(d -> {
            Task dt = depTasks.get(d.getDependsOnTaskId());
            return DependencyResponse.builder()
                    .id(d.getId())
                    .taskId(d.getTaskId())
                    .dependsOnTaskId(d.getDependsOnTaskId())
                    .dependsOnTitle(dt != null ? dt.getTitle() : "Unknown")
                    .dependsOnStatus(dt != null ? dt.getStatus() : null)
                    .dependencyType(d.getDependencyType())
                    .build();
        }).toList();

        response.setSubtasks(subtasks);
        response.setComments(comments);
        response.setAttachments(attachments);
        response.setDependencies(deps);
        return response;
    }

    private SubtaskResponse toSubtaskResponse(Subtask s) {
        return SubtaskResponse.builder()
                .id(s.getId())
                .taskId(s.getTaskId())
                .title(s.getTitle())
                .completed(s.isCompleted())
                .position(s.getPosition())
                .assigneeId(s.getAssigneeId())
                .createdAt(s.getCreatedAt())
                .build();
    }

    private AttachmentResponse toAttachmentResponse(TaskAttachment a) {
        return AttachmentResponse.builder()
                .id(a.getId())
                .taskId(a.getTaskId())
                .uploadedBy(a.getUploadedBy())
                .fileName(a.getFileName())
                .contentType(a.getContentType())
                .fileSize(a.getFileSize())
                .storageProvider(a.getStorageProvider())
                .createdAt(a.getCreatedAt())
                .build();
    }
}
