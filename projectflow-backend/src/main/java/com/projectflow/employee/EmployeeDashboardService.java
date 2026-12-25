package com.projectflow.employee;

import com.projectflow.audit.AuditLogRepository;
import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.common.PageResponse;
import com.projectflow.employee.EmployeeDtos.*;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.NotificationService;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.project.ProjectService;
import com.projectflow.security.SecurityUtils;
import com.projectflow.task.*;
import com.projectflow.task.TaskDtos.AttachmentResponse;
import com.projectflow.task.TaskDtos.CommentRequest;
import com.projectflow.task.TaskDtos.CommentResponse;
import com.projectflow.task.TaskService.DownloadedAttachment;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EmployeeDashboardService {

    private static final long MAX_UPLOAD_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
            "txt", "csv", "md", "png", "jpg", "jpeg", "webp", "gif", "zip"
    );
    private static final Set<TaskStatus> COMPLETED_STATUSES = Set.of(TaskStatus.DONE, TaskStatus.COMPLETED);
    private static final Set<TaskStatus> PENDING_STATUSES = Set.of(TaskStatus.TODO, TaskStatus.ASSIGNED, TaskStatus.REVISION_REQUIRED);
    private static final Set<TaskStatus> SUBMITTED_STATUSES = Set.of(TaskStatus.SUBMITTED, TaskStatus.IN_REVIEW);

    private final OrganizationMemberRepository orgMemberRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationAccessService orgAccessService;
    private final AnnouncementRepository announcementRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectService projectService;
    private final TaskRepository taskRepository;
    private final TaskAttachmentRepository attachmentRepository;
    private final TaskCommentRepository commentRepository;
    private final TaskService taskService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public EmployeeDashboardResponse getDashboard(UUID requestedOrgId) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Project> assignedProjects = loadAssignedProjects(userId, allowedOrgIds);
        List<Task> myTasks = loadMyTasks(userId, allowedOrgIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        long completed = myTasks.stream().filter(t -> COMPLETED_STATUSES.contains(t.getStatus())).count();
        long pending = myTasks.stream().filter(t -> PENDING_STATUSES.contains(t.getStatus())).count();
        long inProgress = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count();
        long blocked = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.BLOCKED).count();
        long submitted = myTasks.stream().filter(t -> SUBMITTED_STATUSES.contains(t.getStatus())).count();
        long revision = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.REVISION_REQUIRED).count();
        long overdue = myTasks.stream().filter(t -> isTaskOverdue(t, today)).count();
        long upcoming = myTasks.stream()
                .filter(t -> !COMPLETED_STATUSES.contains(t.getStatus())
                        && t.getDueDate() != null
                        && !t.getDueDate().isBefore(today)
                        && !t.getDueDate().isAfter(today.plusDays(14)))
                .count();

        int avgProgress = myTasks.isEmpty() ? 0 :
                (int) Math.round(myTasks.stream()
                        .mapToInt(t -> COMPLETED_STATUSES.contains(t.getStatus()) ? 100 : t.getProgressPercent())
                        .average().orElse(0));

        Map<UUID, Project> projectMap = loadProjectsByIds(
                myTasks.stream().map(Task::getProjectId).collect(Collectors.toSet()));
        Map<UUID, User> users = loadUsersForTasks(myTasks);
        List<EmployeeProjectSummary> projectSummaries = buildProjectSummaries(assignedProjects, myTasks, userId);

        List<EmployeeTaskItem> todaysTasks = myTasks.stream()
                .filter(t -> !COMPLETED_STATUSES.contains(t.getStatus())
                        && ((t.getDueDate() != null && t.getDueDate().equals(today))
                        || t.getStatus() == TaskStatus.IN_PROGRESS
                        || t.getStatus() == TaskStatus.REVISION_REQUIRED))
                .limit(8)
                .map(t -> toTaskItem(t, projectMap, users, false))
                .toList();

        List<EmployeeTaskItem> upcomingDeadlines = myTasks.stream()
                .filter(t -> !COMPLETED_STATUSES.contains(t.getStatus()) && t.getDueDate() != null)
                .sorted(Comparator.comparing(Task::getDueDate))
                .limit(8)
                .map(t -> toTaskItem(t, projectMap, users, false))
                .toList();

        List<AuditLogResponse> recentActivities = auditLogRepository
                .findTop30ByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(a -> a.getOrganizationId() == null || allowedOrgIds.contains(a.getOrganizationId()))
                .limit(10)
                .map(AuditLogResponse::from)
                .toList();

        PageResponse<NotificationResponse> notifPage =
                notificationService.listMyNotifications(false, PageRequest.of(0, 8));

        List<EmployeeAnnouncementItem> announcements = allowedOrgIds.stream()
                .flatMap(orgId -> announcementRepository
                        .findByOrganizationIdAndArchivedFalseOrderByPublishedAtDesc(orgId).stream())
                .sorted(Comparator.comparing(Announcement::getPublishedAt).reversed())
                .limit(5)
                .map(a -> EmployeeAnnouncementItem.builder()
                        .id(a.getId())
                        .title(a.getTitle())
                        .content(a.getContent())
                        .audience(a.getAudience())
                        .publishedAt(a.getPublishedAt())
                        .build())
                .toList();

        return EmployeeDashboardResponse.builder()
                .totalAssignedProjects(assignedProjects.size())
                .totalAssignedTasks(myTasks.size())
                .pendingTasks(pending)
                .inProgressTasks(inProgress)
                .blockedTasks(blocked)
                .submittedTasks(submitted)
                .revisionRequiredTasks(revision)
                .completedTasks(completed)
                .upcomingDeadlinesCount(upcoming)
                .overdueTasksCount(overdue)
                .averageProgressPercent(avgProgress)
                .unreadNotificationsCount(notificationService.unreadCount())
                .tasksByStatus(buildStatusCounts(myTasks))
                .recentProjects(projectSummaries.stream().limit(5).toList())
                .todaysTasks(todaysTasks)
                .upcomingDeadlines(upcomingDeadlines)
                .recentActivities(recentActivities)
                .teamNotifications(notifPage.getContent())
                .announcements(announcements)
                .build();
    }

    @Transactional(readOnly = true)
    public List<EmployeeProjectSummary> listMyProjects(UUID requestedOrgId, String search) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Project> assigned = loadAssignedProjects(userId, allowedOrgIds);
        if (StringUtils.hasText(search)) {
            String q = search.trim().toLowerCase();
            assigned = assigned.stream()
                    .filter(p -> p.getName().toLowerCase().contains(q)
                            || (p.getCode() != null && p.getCode().toLowerCase().contains(q))
                            || (p.getDescription() != null && p.getDescription().toLowerCase().contains(q)))
                    .toList();
        }
        List<Task> myTasks = loadMyTasks(userId, allowedOrgIds);
        return buildProjectSummaries(assigned, myTasks, userId);
    }

    @Transactional(readOnly = true)
    public EmployeeProjectDetail getMyProjectDetail(UUID projectId) {
        UUID userId = SecurityUtils.currentUserId();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        requireProjectMemberOrPrivileged(project, userId);

        Organization org = organizationRepository.findById(project.getOrganizationId()).orElse(null);
        List<ProjectMember> rawMembers = projectMemberRepository.findByProjectId(projectId);
        Map<UUID, User> memberUsers = userRepository.findAllById(
                        rawMembers.stream().map(ProjectMember::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<EmployeeMemberInfo> members = rawMembers.stream().map(pm -> {
            User u = memberUsers.get(pm.getUserId());
            return EmployeeMemberInfo.builder()
                    .userId(pm.getUserId())
                    .fullName(u != null ? u.getFullName() : "Member")
                    .email(u != null ? u.getEmail() : "")
                    .jobTitle(u != null ? u.getJobTitle() : null)
                    .projectRole(pm.getRole())
                    .build();
        }).toList();

        EmployeeMemberInfo pm = members.stream()
                .filter(m -> m.getProjectRole() == ProjectRole.PROJECT_MANAGER)
                .findFirst().orElse(null);

        List<Task> projectTasks = taskRepository.findByProjectIdOrderByStatusAscPositionAscCreatedAtAsc(projectId);
        long completedCount = projectTasks.stream().filter(t -> COMPLETED_STATUSES.contains(t.getStatus())).count();
        List<Task> myTasks = projectTasks.stream().filter(t -> userId.equals(t.getAssigneeId())).toList();

        Map<UUID, Project> projectMap = Map.of(projectId, project);
        Map<UUID, User> taskUsers = loadUsersForTasks(myTasks);
        List<EmployeeTaskItem> myTaskItems = myTasks.stream()
                .map(t -> toTaskItem(t, projectMap, taskUsers, false)).toList();

        List<EmployeeFileItem> files = buildFilesForTasks(projectTasks, projectMap);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        boolean overdue = project.getDeadline() != null
                && project.getDeadline().isBefore(today)
                && project.getStatus() != ProjectStatus.COMPLETED
                && project.getStatus() != ProjectStatus.ARCHIVED;

        return EmployeeProjectDetail.builder()
                .id(project.getId())
                .organizationId(project.getOrganizationId())
                .organizationName(org != null ? org.getName() : "")
                .name(project.getName())
                .code(project.getCode())
                .description(project.getDescription())
                .status(project.getStatus())
                .priority(project.getPriority())
                .startDate(project.getStartDate())
                .deadline(project.getDeadline())
                .progressPercent(project.getProgressPercent())
                .projectManagerName(pm != null ? pm.getFullName() : null)
                .projectManagerEmail(pm != null ? pm.getEmail() : null)
                .members(members)
                .myTasks(myTaskItems)
                .files(files)
                .totalTasks(projectTasks.size())
                .completedTasks(completedCount)
                .overdue(overdue)
                .build();
    }

    @Transactional(readOnly = true)
    public List<EmployeeTaskItem> listMyTasks(UUID requestedOrgId, UUID projectId, TaskStatus status,
                                              Priority priority, String search, String dueBucket) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Task> tasks = loadMyTasks(userId, allowedOrgIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        if (projectId != null) {
            tasks = tasks.stream().filter(t -> projectId.equals(t.getProjectId())).toList();
        }
        if (status != null) {
            tasks = tasks.stream().filter(t -> t.getStatus() == status).toList();
        }
        if (priority != null) {
            tasks = tasks.stream().filter(t -> t.getPriority() == priority).toList();
        }
        if (StringUtils.hasText(search)) {
            String q = search.trim().toLowerCase();
            tasks = tasks.stream()
                    .filter(t -> t.getTitle().toLowerCase().contains(q)
                            || (t.getDescription() != null && t.getDescription().toLowerCase().contains(q)))
                    .toList();
        }
        if (StringUtils.hasText(dueBucket)) {
            String bucket = dueBucket.trim().toLowerCase();
            tasks = tasks.stream().filter(t -> switch (bucket) {
                case "today" -> !COMPLETED_STATUSES.contains(t.getStatus()) && today.equals(t.getDueDate());
                case "overdue" -> isTaskOverdue(t, today);
                case "upcoming" -> !COMPLETED_STATUSES.contains(t.getStatus())
                        && t.getDueDate() != null
                        && !t.getDueDate().isBefore(today)
                        && !t.getDueDate().isAfter(today.plusDays(14));
                default -> true;
            }).toList();
        }

        Map<UUID, Project> projectMap = loadProjectsByIds(
                tasks.stream().map(Task::getProjectId).collect(Collectors.toSet()));
        Map<UUID, User> users = loadUsersForTasks(tasks);
        return tasks.stream().map(t -> toTaskItem(t, projectMap, users, false)).toList();
    }

    @Transactional(readOnly = true)
    public EmployeeTaskItem getMyTaskDetail(UUID taskId) {
        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        if (!userId.equals(task.getAssigneeId())) {
            requireProjectMemberOrPrivileged(project, userId);
        }
        Map<UUID, Project> projectMap = Map.of(project.getId(), project);
        Map<UUID, User> users = loadUsersForTasks(List.of(task));
        return toTaskItem(task, projectMap, users, true);
    }

    @Transactional
    public EmployeeTaskItem updateTaskStatus(UUID taskId, UpdateTaskStatusRequest request) {
        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        boolean isPrivileged = requireTaskAssigneeOrPrivileged(task, userId);

        TaskStatus nextStatus = request.getStatus();
        if (!isPrivileged && COMPLETED_STATUSES.contains(nextStatus)) {
            throw ApiException.forbidden(
                    "Employees cannot mark tasks as completed directly. Please submit your deliverable for Project Manager review.");
        }
        if (!isPrivileged && nextStatus == TaskStatus.REVISION_REQUIRED) {
            throw ApiException.forbidden("Only a Project Manager or Admin can request revisions.");
        }
        if (nextStatus == TaskStatus.BLOCKED && !StringUtils.hasText(request.getBlockerReason())) {
            throw ApiException.badRequest("Please provide a blocker reason when marking a task as BLOCKED.");
        }

        TaskStatus oldStatus = task.getStatus();
        task.setStatus(nextStatus);
        if (request.getProgressPercent() != null) {
            task.setProgressPercent(request.getProgressPercent());
        } else if (COMPLETED_STATUSES.contains(nextStatus)) {
            task.setProgressPercent(100);
        } else if (nextStatus == TaskStatus.SUBMITTED || nextStatus == TaskStatus.IN_REVIEW) {
            task.setProgressPercent(100);
        } else if (nextStatus == TaskStatus.IN_PROGRESS && task.getProgressPercent() == 0) {
            task.setProgressPercent(25);
        }

        if (nextStatus == TaskStatus.BLOCKED) {
            task.setBlockerReason(request.getBlockerReason().trim());
        } else if (nextStatus != TaskStatus.BLOCKED && StringUtils.hasText(request.getBlockerReason())) {
            task.setBlockerReason(request.getBlockerReason().trim());
        } else if (oldStatus == TaskStatus.BLOCKED) {
            task.setBlockerReason(null);
        }

        if (COMPLETED_STATUSES.contains(nextStatus)) {
            task.setCompletedAt(Instant.now());
        }
        if (nextStatus == TaskStatus.SUBMITTED) {
            task.setSubmittedAt(Instant.now());
        }

        task = taskRepository.save(task);
        recalculateProjectProgress(task.getProjectId());

        User actor = userRepository.findById(userId).orElse(null);
        auditService.log(task.getOrganizationId(), userId, actor != null ? actor.getEmail() : "",
                "EMPLOYEE_TASK_STATUS_UPDATED", "TASK", task.getId(),
                "Status changed from " + oldStatus + " to " + nextStatus + " (" + task.getProgressPercent() + "%)", null);

        if (nextStatus == TaskStatus.BLOCKED || nextStatus == TaskStatus.SUBMITTED) {
            notifyManagers(task, userId,
                    nextStatus == TaskStatus.BLOCKED ? NotificationType.TASK_UPDATED : NotificationType.TASK_SUBMITTED,
                    (nextStatus == TaskStatus.BLOCKED ? "Task blocked: " : "Task submitted: ") + task.getTitle(),
                    nextStatus == TaskStatus.BLOCKED
                            ? "Blocker reported: " + task.getBlockerReason()
                            : "Deliverable submitted for review.");
        }

        return getMyTaskDetail(task.getId());
    }

    @Transactional
    public EmployeeTaskItem submitDeliverable(UUID taskId, SubmitTaskRequest request) {
        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        requireTaskAssigneeOrPrivileged(task, userId);

        task.setStatus(TaskStatus.SUBMITTED);
        task.setProgressPercent(100);
        task.setBlockerReason(null);
        task.setSubmissionNote(request != null && StringUtils.hasText(request.getSubmissionNote())
                ? request.getSubmissionNote().trim() : null);
        task.setSubmittedAt(Instant.now());
        task = taskRepository.save(task);

        User actor = userRepository.findById(userId).orElse(null);
        auditService.log(task.getOrganizationId(), userId, actor != null ? actor.getEmail() : "",
                "TASK_SUBMITTED", "TASK", task.getId(),
                "Submitted deliverable for review"
                        + (task.getSubmissionNote() != null ? ": " + task.getSubmissionNote() : ""), null);

        notifyManagers(task, userId, NotificationType.TASK_SUBMITTED,
                "Deliverable submitted: " + task.getTitle(),
                (actor != null ? actor.getFullName() : "An employee") + " submitted '" + task.getTitle() + "' for review.");

        return getMyTaskDetail(task.getId());
    }

    @Transactional
    public CommentResponse addComment(UUID taskId, CommentRequest request) {
        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        if (!userId.equals(task.getAssigneeId())) {
            requireProjectMemberOrPrivileged(project, userId);
        }
        return taskService.addComment(taskId, request);
    }

    @Transactional(readOnly = true)
    public List<EmployeeCalendarItem> getCalendar(UUID requestedOrgId, LocalDate start, LocalDate end) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Task> tasks = loadMyTasks(userId, allowedOrgIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        Map<UUID, Project> projectMap = loadProjectsByIds(
                tasks.stream().map(Task::getProjectId).collect(Collectors.toSet()));

        return tasks.stream()
                .filter(t -> t.getDueDate() != null || t.getStartDate() != null)
                .filter(t -> {
                    LocalDate effective = t.getDueDate() != null ? t.getDueDate() : t.getStartDate();
                    if (start != null && effective.isBefore(start)) return false;
                    if (end != null && effective.isAfter(end)) return false;
                    return true;
                })
                .map(t -> {
                    Project p = projectMap.get(t.getProjectId());
                    boolean completed = COMPLETED_STATUSES.contains(t.getStatus());
                    return EmployeeCalendarItem.builder()
                            .taskId(t.getId())
                            .projectId(t.getProjectId())
                            .projectName(p != null ? p.getName() : "Project")
                            .title(t.getTitle())
                            .status(t.getStatus())
                            .priority(t.getPriority())
                            .startDate(t.getStartDate())
                            .dueDate(t.getDueDate())
                            .progressPercent(completed ? 100 : t.getProgressPercent())
                            .overdue(isTaskOverdue(t, today))
                            .completed(completed)
                            .build();
                })
                .sorted(Comparator.comparing(i -> i.getDueDate() != null ? i.getDueDate() : i.getStartDate()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EmployeeFileItem> listAuthorizedFiles(UUID requestedOrgId, UUID projectId) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Project> assignedProjects = loadAssignedProjects(userId, allowedOrgIds);
        if (projectId != null) {
            assignedProjects = assignedProjects.stream().filter(p -> p.getId().equals(projectId)).toList();
        }
        if (assignedProjects.isEmpty()) return List.of();
        Map<UUID, Project> projectMap = assignedProjects.stream()
                .collect(Collectors.toMap(Project::getId, Function.identity()));
        List<Task> tasks = taskRepository.findByProjectIdIn(new ArrayList<>(projectMap.keySet()));
        return buildFilesForTasks(tasks, projectMap);
    }

    @Transactional
    public AttachmentResponse uploadFile(UUID taskId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("File cannot be empty");
        }
        if (file.getSize() > MAX_UPLOAD_BYTES) {
            throw ApiException.badRequest("File exceeds maximum allowed size of 10 MB");
        }
        String fileName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().trim();
        int dot = fileName.lastIndexOf('.');
        String ext = dot >= 0 && dot < fileName.length() - 1 ? fileName.substring(dot + 1).toLowerCase() : "";
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw ApiException.badRequest("File type '." + ext + "' is not allowed. Permitted: "
                    + String.join(", ", ALLOWED_EXTENSIONS));
        }

        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        if (!userId.equals(task.getAssigneeId())) {
            requireProjectMemberOrPrivileged(project, userId);
        }
        return taskService.uploadAttachment(taskId, file);
    }

    @Transactional(readOnly = true)
    public DownloadedAttachment downloadFile(UUID taskId, UUID attachmentId) {
        UUID userId = SecurityUtils.currentUserId();
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        if (!userId.equals(task.getAssigneeId())) {
            requireProjectMemberOrPrivileged(project, userId);
        }
        return taskService.downloadAttachment(taskId, attachmentId);
    }

    @Transactional(readOnly = true)
    public EmployeePerformanceResponse getPerformance(UUID requestedOrgId) {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> allowedOrgIds = resolveAllowedOrgIds(userId, requestedOrgId);
        List<Project> assignedProjects = loadAssignedProjects(userId, allowedOrgIds);
        List<Task> myTasks = loadMyTasks(userId, allowedOrgIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        long completed = myTasks.stream().filter(t -> COMPLETED_STATUSES.contains(t.getStatus())).count();
        long pending = myTasks.stream().filter(t -> PENDING_STATUSES.contains(t.getStatus())).count();
        long inProgress = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count();
        long blocked = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.BLOCKED).count();
        long submitted = myTasks.stream().filter(t -> SUBMITTED_STATUSES.contains(t.getStatus())).count();
        long revision = myTasks.stream().filter(t -> t.getStatus() == TaskStatus.REVISION_REQUIRED).count();
        long overdue = myTasks.stream().filter(t -> isTaskOverdue(t, today)).count();

        List<Task> completedWithDeadline = myTasks.stream()
                .filter(t -> COMPLETED_STATUSES.contains(t.getStatus()) && t.getDueDate() != null)
                .toList();
        long onTime = completedWithDeadline.stream()
                .filter(t -> t.getCompletedAt() != null
                        && !t.getCompletedAt().atZone(ZoneOffset.UTC).toLocalDate().isAfter(t.getDueDate()))
                .count();

        int onTimeRate = completedWithDeadline.isEmpty() ? 0 : (int) Math.round((onTime * 100.0) / completedWithDeadline.size());
        int completionRate = myTasks.isEmpty() ? 0 : (int) Math.round((completed * 100.0) / myTasks.size());

        List<AuditLogResponse> recentActivity = auditLogRepository
                .findTop30ByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(a -> a.getOrganizationId() == null || allowedOrgIds.contains(a.getOrganizationId()))
                .limit(15)
                .map(AuditLogResponse::from)
                .toList();

        return EmployeePerformanceResponse.builder()
                .totalAssigned(myTasks.size())
                .completed(completed)
                .pending(pending)
                .inProgress(inProgress)
                .blocked(blocked)
                .submitted(submitted)
                .revisionRequired(revision)
                .overdue(overdue)
                .completedOnTime(onTime)
                .completedWithDeadline(completedWithDeadline.size())
                .onTimeCompletionRate(onTimeRate)
                .completionRate(completionRate)
                .tasksByStatus(buildStatusCounts(myTasks))
                .projectHistory(buildProjectSummaries(assignedProjects, myTasks, userId))
                .recentActivity(recentActivity)
                .build();
    }

    @Transactional(readOnly = true)
    public EmployeeProfileResponse getProfile() {
        UUID userId = SecurityUtils.currentUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        List<String> orgNames = orgMemberRepository.findByUserId(userId).stream()
                .map(m -> organizationRepository.findById(m.getOrganizationId())
                        .map(Organization::getName).orElse(null))
                .filter(Objects::nonNull)
                .toList();
        return toProfileResponse(user, orgNames);
    }

    @Transactional
    public EmployeeProfileResponse updateProfile(UpdateEmployeeProfileRequest request) {
        UUID userId = SecurityUtils.currentUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));

        if (StringUtils.hasText(request.getFullName())) {
            user.setFullName(request.getFullName().trim());
        }
        if (request.getJobTitle() != null) {
            user.setJobTitle(request.getJobTitle().trim());
        }
        if (request.getPhoneNumber() != null) {
            user.setPhoneNumber(request.getPhoneNumber().trim());
        }
        if (request.getCountry() != null) {
            user.setCountry(request.getCountry().trim());
        }
        if (request.getDepartment() != null) {
            user.setDepartment(request.getDepartment().trim());
        }
        if (StringUtils.hasText(request.getThemePreference())) {
            String theme = request.getThemePreference().trim().toLowerCase();
            if ("light".equals(theme) || "dark".equals(theme)) {
                user.setThemePreference(theme);
            }
        }
        user = userRepository.save(user);

        auditService.log(null, userId, user.getEmail(),
                "EMPLOYEE_PROFILE_UPDATED", "USER", userId, "Updated employee profile settings", null);
        return getProfile();
    }

    // --- Helpers ---

    private Set<UUID> resolveAllowedOrgIds(UUID userId, UUID requestedOrgId) {
        if (requestedOrgId != null) {
            orgAccessService.requireMembership(requestedOrgId);
            return Set.of(requestedOrgId);
        }
        return orgMemberRepository.findByUserId(userId).stream()
                .map(OrganizationMember::getOrganizationId)
                .collect(Collectors.toSet());
    }

    private List<Project> loadAssignedProjects(UUID userId, Set<UUID> allowedOrgIds) {
        if (allowedOrgIds.isEmpty()) return List.of();
        List<UUID> memberProjectIds = projectMemberRepository.findByUserId(userId).stream()
                .map(ProjectMember::getProjectId).toList();
        if (memberProjectIds.isEmpty()) return List.of();
        return projectRepository.findAllById(memberProjectIds).stream()
                .filter(p -> allowedOrgIds.contains(p.getOrganizationId()) && !p.isArchived())
                .sorted(Comparator.comparing(Project::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private List<Task> loadMyTasks(UUID userId, Set<UUID> allowedOrgIds) {
        if (allowedOrgIds.isEmpty()) return List.of();
        return taskRepository.findByAssigneeIdOrderByDueDateAscCreatedAtDesc(userId).stream()
                .filter(t -> allowedOrgIds.contains(t.getOrganizationId()))
                .toList();
    }

    private void requireProjectMemberOrPrivileged(Project project, UUID userId) {
        if (SecurityUtils.isSuperAdmin()) return;
        OrgRole orgRole = orgAccessService.requireMembership(project.getOrganizationId());
        if (orgRole == OrgRole.ORGANIZATION_ADMIN || orgRole == OrgRole.CEO || orgRole == OrgRole.PROJECT_MANAGER) {
            return;
        }
        if (!projectMemberRepository.existsByProjectIdAndUserId(project.getId(), userId)) {
            throw ApiException.forbidden("You are not assigned to this project");
        }
    }

    private boolean requireTaskAssigneeOrPrivileged(Task task, UUID userId) {
        if (SecurityUtils.isSuperAdmin()) return true;
        OrgRole orgRole = orgAccessService.requireMembership(task.getOrganizationId());
        boolean isPrivileged = orgRole == OrgRole.ORGANIZATION_ADMIN || orgRole == OrgRole.PROJECT_MANAGER;
        if (!isPrivileged && !userId.equals(task.getAssigneeId())) {
            throw ApiException.forbidden("Only the assigned employee, Project Manager, or Admin can update this task");
        }
        return isPrivileged;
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

    private void notifyManagers(Task task, UUID actorId, NotificationType type, String title, String message) {
        Set<UUID> recipients = new HashSet<>();
        if (task.getReporterId() != null && !task.getReporterId().equals(actorId)) {
            recipients.add(task.getReporterId());
        }
        projectMemberRepository.findByProjectId(task.getProjectId()).stream()
                .filter(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER && !pm.getUserId().equals(actorId))
                .forEach(pm -> recipients.add(pm.getUserId()));
        recipients.forEach(rid ->
                notificationService.notify(task.getOrganizationId(), rid, actorId, type, title, message, "TASK", task.getId()));
    }

    private List<EmployeeProjectSummary> buildProjectSummaries(List<Project> projects, List<Task> myTasks, UUID userId) {
        if (projects.isEmpty()) return List.of();
        Map<UUID, Organization> orgMap = organizationRepository.findAllById(
                        projects.stream().map(Project::getOrganizationId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Organization::getId, Function.identity()));
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        return projects.stream().map(p -> {
            List<ProjectMember> pms = projectMemberRepository.findByProjectId(p.getId());
            ProjectMember pmEntry = pms.stream()
                    .filter(m -> m.getRole() == ProjectRole.PROJECT_MANAGER)
                    .findFirst().orElse(null);
            User pmUser = pmEntry != null ? userRepository.findById(pmEntry.getUserId()).orElse(null) : null;
            List<Task> projMyTasks = myTasks.stream().filter(t -> t.getProjectId().equals(p.getId())).toList();
            long doneCount = projMyTasks.stream().filter(t -> COMPLETED_STATUSES.contains(t.getStatus())).count();
            Organization org = orgMap.get(p.getOrganizationId());
            boolean overdue = p.getDeadline() != null
                    && p.getDeadline().isBefore(today)
                    && p.getStatus() != ProjectStatus.COMPLETED
                    && p.getStatus() != ProjectStatus.ARCHIVED;

            return EmployeeProjectSummary.builder()
                    .id(p.getId())
                    .organizationId(p.getOrganizationId())
                    .organizationName(org != null ? org.getName() : "")
                    .name(p.getName())
                    .code(p.getCode())
                    .description(p.getDescription())
                    .status(p.getStatus())
                    .priority(p.getPriority())
                    .startDate(p.getStartDate())
                    .deadline(p.getDeadline())
                    .progressPercent(p.getProgressPercent())
                    .projectManagerName(pmUser != null ? pmUser.getFullName() : null)
                    .projectManagerEmail(pmUser != null ? pmUser.getEmail() : null)
                    .memberCount(pms.size())
                    .myTaskCount(projMyTasks.size())
                    .myCompletedTaskCount(doneCount)
                    .overdue(overdue)
                    .build();
        }).toList();
    }

    private List<EmployeeFileItem> buildFilesForTasks(List<Task> tasks, Map<UUID, Project> projectMap) {
        if (tasks.isEmpty()) return List.of();
        Map<UUID, Task> taskMap = tasks.stream().collect(Collectors.toMap(Task::getId, Function.identity()));
        List<TaskAttachment> attachments = attachmentRepository.findByTaskIdInOrderByCreatedAtDesc(
                new ArrayList<>(taskMap.keySet()));
        if (attachments.isEmpty()) return List.of();
        Map<UUID, User> uploaders = userRepository.findAllById(
                        attachments.stream().map(TaskAttachment::getUploadedBy).filter(Objects::nonNull).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        return attachments.stream().map(a -> {
            Task t = taskMap.get(a.getTaskId());
            Project p = t != null ? projectMap.get(t.getProjectId()) : null;
            User u = a.getUploadedBy() != null ? uploaders.get(a.getUploadedBy()) : null;
            return EmployeeFileItem.builder()
                    .id(a.getId())
                    .taskId(a.getTaskId())
                    .taskTitle(t != null ? t.getTitle() : "Task")
                    .projectId(p != null ? p.getId() : null)
                    .projectName(p != null ? p.getName() : "Project")
                    .uploadedBy(a.getUploadedBy())
                    .uploadedByName(u != null ? u.getFullName() : "Unknown")
                    .fileName(a.getFileName())
                    .contentType(a.getContentType())
                    .fileSize(a.getFileSize())
                    .storageProvider(a.getStorageProvider())
                    .createdAt(a.getCreatedAt())
                    .build();
        }).toList();
    }

    private EmployeeTaskItem toTaskItem(Task t, Map<UUID, Project> projectMap, Map<UUID, User> users, boolean includeDetails) {
        Project p = projectMap.get(t.getProjectId());
        User assignee = t.getAssigneeId() != null ? users.get(t.getAssigneeId()) : null;
        User reporter = t.getReporterId() != null ? users.get(t.getReporterId()) : null;
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        List<CommentResponse> comments = List.of();
        List<AttachmentResponse> attachments = List.of();
        if (includeDetails) {
            List<TaskComment> rawComments = commentRepository.findByTaskIdOrderByCreatedAtAsc(t.getId());
            Map<UUID, User> commentAuthors = userRepository.findAllById(
                            rawComments.stream().map(TaskComment::getAuthorId).filter(Objects::nonNull).toList()).stream()
                    .collect(Collectors.toMap(User::getId, Function.identity()));
            comments = rawComments.stream().map(c -> {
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

            attachments = attachmentRepository.findByTaskIdOrderByCreatedAtDesc(t.getId()).stream()
                    .map(a -> AttachmentResponse.builder()
                            .id(a.getId())
                            .taskId(a.getTaskId())
                            .uploadedBy(a.getUploadedBy())
                            .fileName(a.getFileName())
                            .contentType(a.getContentType())
                            .fileSize(a.getFileSize())
                            .storageProvider(a.getStorageProvider())
                            .createdAt(a.getCreatedAt())
                            .build())
                    .toList();
        }

        return EmployeeTaskItem.builder()
                .id(t.getId())
                .organizationId(t.getOrganizationId())
                .projectId(t.getProjectId())
                .projectName(p != null ? p.getName() : "Project")
                .projectCode(p != null ? p.getCode() : "")
                .title(t.getTitle())
                .description(t.getDescription())
                .status(t.getStatus())
                .priority(t.getPriority())
                .assigneeId(t.getAssigneeId())
                .assigneeName(assignee != null ? assignee.getFullName() : null)
                .reporterId(t.getReporterId())
                .assignedByName(reporter != null ? reporter.getFullName() : null)
                .startDate(t.getStartDate())
                .dueDate(t.getDueDate())
                .progressPercent(COMPLETED_STATUSES.contains(t.getStatus()) ? 100 : t.getProgressPercent())
                .estimatedHours(t.getEstimatedHours())
                .blockerReason(t.getBlockerReason())
                .submissionNote(t.getSubmissionNote())
                .revisionNote(t.getRevisionNote())
                .submittedAt(t.getSubmittedAt())
                .completedAt(t.getCompletedAt())
                .attachmentCount(attachmentRepository.countByTaskId(t.getId()))
                .commentCount(commentRepository.countByTaskId(t.getId()))
                .overdue(isTaskOverdue(t, today))
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .comments(comments)
                .attachments(attachments)
                .build();
    }

    private List<StatusCountItem> buildStatusCounts(List<Task> tasks) {
        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("TODO", 0L);
        counts.put("ASSIGNED", 0L);
        counts.put("IN_PROGRESS", 0L);
        counts.put("BLOCKED", 0L);
        counts.put("SUBMITTED", 0L);
        counts.put("REVISION_REQUIRED", 0L);
        counts.put("COMPLETED", 0L);

        for (Task t : tasks) {
            String key = switch (t.getStatus()) {
                case DONE, COMPLETED -> "COMPLETED";
                case IN_REVIEW, SUBMITTED -> "SUBMITTED";
                default -> t.getStatus().name();
            };
            counts.merge(key, 1L, Long::sum);
        }
        return counts.entrySet().stream()
                .map(e -> new StatusCountItem(e.getKey(), e.getValue()))
                .toList();
    }

    private Map<UUID, Project> loadProjectsByIds(Set<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return projectRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Project::getId, Function.identity()));
    }

    private Map<UUID, User> loadUsersForTasks(List<Task> tasks) {
        Set<UUID> ids = new HashSet<>();
        for (Task t : tasks) {
            if (t.getAssigneeId() != null) ids.add(t.getAssigneeId());
            if (t.getReporterId() != null) ids.add(t.getReporterId());
        }
        if (ids.isEmpty()) return Map.of();
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private boolean isTaskOverdue(Task t, LocalDate today) {
        return !COMPLETED_STATUSES.contains(t.getStatus())
                && t.getDueDate() != null
                && t.getDueDate().isBefore(today);
    }

    private EmployeeProfileResponse toProfileResponse(User user, List<String> organizations) {
        return EmployeeProfileResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .role(user.getRole())
                .jobTitle(user.getJobTitle())
                .phoneNumber(user.getPhoneNumber())
                .country(user.getCountry())
                .department(user.getDepartment())
                .themePreference(user.getThemePreference())
                .emailVerified(user.isEmailVerified())
                .authProvider(user.getAuthProvider() != null ? user.getAuthProvider().name() : "LOCAL")
                .lastLoginAt(user.getLastLoginAt())
                .organizations(organizations)
                .build();
    }
}
