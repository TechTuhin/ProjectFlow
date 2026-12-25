package com.projectflow.projectmanager;

import com.projectflow.audit.AuditLogRepository;
import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.NotificationService;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.project.ProjectService;
import com.projectflow.projectmanager.ProjectManagerDtos.*;
import com.projectflow.security.SecurityUtils;
import com.projectflow.task.Task;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProjectManagerService {

    private static final Set<TaskStatus> COMPLETED_TASK_STATUSES = Set.of(TaskStatus.DONE, TaskStatus.COMPLETED);
    private static final Set<TaskStatus> REVIEW_TASK_STATUSES = Set.of(TaskStatus.SUBMITTED, TaskStatus.IN_REVIEW);
    private static final Set<ProjectStatus> REVIEW_PROJECT_STATUSES = Set.of(ProjectStatus.UNDER_REVIEW, ProjectStatus.SUBMITTED, ProjectStatus.CLIENT_REVIEW);
    private static final Set<ProjectRequestStatus> PENDING_REQ_STATUSES = Set.of(ProjectRequestStatus.PENDING, ProjectRequestStatus.UNDER_REVIEW, ProjectRequestStatus.CHANGES_REQUESTED);

    private final OrganizationAccessService orgAccessService;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository orgMemberRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectService projectService;
    private final TaskRepository taskRepository;
    private final ProjectRequestRepository requestRepository;
    private final MilestoneRepository milestoneRepository;
    private final ProjectDeliverableRepository deliverableRepository;
    private final ProjectReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final AuditLogRepository auditLogRepository;

    // --- Dashboard ---

    @Transactional(readOnly = true)
    public PmDashboardResponse getDashboard(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<Project> projects = projectRepository.findByOrganizationId(orgId).stream()
                .filter(p -> !p.isArchived()).toList();
        List<UUID> projectIds = projects.stream().map(Project::getId).toList();
        List<Task> tasks = projectIds.isEmpty() ? List.of() : taskRepository.findByProjectIdIn(projectIds);
        List<Milestone> milestones = projectIds.isEmpty() ? List.of() : milestoneRepository.findByProjectIdInOrderByDueDateAsc(projectIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        long active = projects.stream().filter(p -> p.getStatus() == ProjectStatus.IN_PROGRESS || p.getStatus() == ProjectStatus.PLANNING).count();
        long underReview = projects.stream().filter(p -> REVIEW_PROJECT_STATUSES.contains(p.getStatus())).count();
        long completed = projects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count();
        long overdue = projects.stream().filter(p -> isProjectOverdue(p, today)).count();

        List<ProjectRequest> received = requestRepository.findByRecipientOrganizationIdOrderByCreatedAtDesc(orgId);
        List<ProjectRequestResponse> pendingReqItems = received.stream()
                .filter(r -> PENDING_REQ_STATUSES.contains(r.getStatus()))
                .limit(6)
                .map(this::toRequestResponse).toList();
        long pendingReqCount = requestRepository.countByRecipientOrganizationIdAndStatusIn(orgId, new ArrayList<>(PENDING_REQ_STATUSES))
                + requestRepository.countBySenderOrganizationIdAndStatusIn(orgId, new ArrayList<>(PENDING_REQ_STATUSES));

        Map<UUID, Project> projectMap = projects.stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        Map<UUID, User> users = loadUsersForTasks(tasks);

        List<PmTaskSummary> pendingTaskReviews = tasks.stream()
                .filter(t -> REVIEW_TASK_STATUSES.contains(t.getStatus()))
                .limit(8)
                .map(t -> toTaskSummary(t, projectMap, users, today)).toList();

        long delayedMilestones = milestones.stream()
                .filter(m -> m.getStatus() != MilestoneStatus.COMPLETED && m.getStatus() != MilestoneStatus.CANCELLED
                        && m.getDueDate() != null && m.getDueDate().isBefore(today))
                .count();

        List<PmDeadlineItem> deadlines = buildUpcomingDeadlines(projects, tasks, milestones, projectMap, today);
        List<PmProjectSummary> summaries = projects.stream()
                .sorted(Comparator.comparing(Project::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(p -> toProjectSummary(p, today)).toList();

        List<AuditLogResponse> activities = auditLogRepository
                .findByOrganizationIdOrderByCreatedAtDesc(orgId, PageRequest.of(0, 10))
                .map(AuditLogResponse::from).getContent();
        PageResponse<NotificationResponse> notifPage =
                notificationService.listMyNotifications(false, PageRequest.of(0, 8));

        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (Project p : projects) {
            byStatus.merge(p.getStatus().name(), 1L, Long::sum);
        }

        return PmDashboardResponse.builder()
                .totalProjects(projects.size())
                .activeProjects(active)
                .pendingRequests(pendingReqCount)
                .projectsUnderReview(underReview)
                .completedProjects(completed)
                .overdueProjects(overdue)
                .pendingTaskReviews(tasks.stream().filter(t -> REVIEW_TASK_STATUSES.contains(t.getStatus())).count())
                .delayedMilestones(delayedMilestones)
                .unreadNotificationsCount(notificationService.unreadCount())
                .projectsByStatus(byStatus.entrySet().stream().map(e -> new ChartItem(e.getKey(), e.getValue())).toList())
                .recentProjects(summaries.stream().limit(6).toList())
                .pendingRequestItems(pendingReqItems)
                .pendingReviews(pendingTaskReviews)
                .upcomingDeadlines(deadlines.stream().limit(8).toList())
                .teamWorkload(buildTeamWorkload(orgId, projects, tasks))
                .recentActivities(activities)
                .notifications(notifPage.getContent())
                .build();
    }

    // --- Projects ---

    @Transactional(readOnly = true)
    public List<PmProjectSummary> listProjects(UUID orgId, ProjectStatus status, String search) {
        orgAccessService.requireManagerOrAdmin(orgId);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return projectRepository.findByOrganizationId(orgId).stream()
                .filter(p -> !p.isArchived())
                .filter(p -> status == null || p.getStatus() == status)
                .filter(p -> !StringUtils.hasText(search) || p.getName().toLowerCase().contains(search.trim().toLowerCase())
                        || p.getCode().toLowerCase().contains(search.trim().toLowerCase()))
                .sorted(Comparator.comparing(Project::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(p -> toProjectSummary(p, today))
                .toList();
    }

    @Transactional(readOnly = true)
    public PmProjectSummary getProject(UUID projectId) {
        Project p = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        return toProjectSummary(p, LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional
    public PmProjectSummary createProject(UUID orgId, CreatePmProjectRequest req) {
        orgAccessService.requireManagerOrAdmin(orgId);
        String code = req.getCode().trim().toUpperCase();
        if (projectRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw ApiException.conflict("A project with code '" + code + "' already exists in this organization");
        }
        if (req.getPartnerOrganizationId() != null && !organizationRepository.existsById(req.getPartnerOrganizationId())) {
            throw ApiException.badRequest("Partner organization not found");
        }
        if (req.getClientUserId() != null && !clientAccessRepository.existsByOrganizationIdAndClientUserIdAndStatus(
                orgId, req.getClientUserId(), ClientAccessStatus.APPROVED)) {
            throw ApiException.badRequest("Client must be approved for this organization before assignment");
        }

        UUID userId = SecurityUtils.currentUserId();
        Project project = Project.builder()
                .organizationId(orgId)
                .name(req.getName().trim())
                .code(code)
                .description(req.getDescription())
                .objectives(req.getObjectives())
                .priority(req.getPriority() != null ? req.getPriority() : Priority.MEDIUM)
                .status(ProjectStatus.PLANNING)
                .budget(req.getBudget())
                .startDate(req.getStartDate())
                .deadline(req.getDeadline())
                .partnerOrganizationId(req.getPartnerOrganizationId())
                .clientUserId(req.getClientUserId())
                .progressPercent(0)
                .archived(false)
                .createdBy(userId)
                .build();
        project = projectRepository.save(project);

        projectMemberRepository.save(ProjectMember.builder()
                .projectId(project.getId())
                .userId(userId)
                .role(ProjectRole.PROJECT_MANAGER)
                .build());

        auditService.log(orgId, userId, SecurityUtils.currentUser().getEmail(),
                "PM_PROJECT_CREATED", "PROJECT", project.getId(),
                "Created project '" + project.getName() + "' (" + code + ")", null);
        return toProjectSummary(project, LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional
    public PmProjectSummary updateProject(UUID projectId, UpdatePmProjectRequest req) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(project.getOrganizationId());

        if (req.getStatus() == ProjectStatus.COMPLETED) {
            long incompleteMandatory = milestoneRepository.countByProjectIdAndMandatoryTrueAndStatusNot(
                    projectId, MilestoneStatus.COMPLETED);
            if (incompleteMandatory > 0) {
                throw ApiException.badRequest("Cannot mark project COMPLETED while " + incompleteMandatory
                        + " mandatory milestone(s) remain incomplete.");
            }
        }

        project.setName(req.getName().trim());
        project.setDescription(req.getDescription());
        project.setObjectives(req.getObjectives());
        if (req.getPriority() != null) project.setPriority(req.getPriority());
        if (req.getStatus() != null) project.setStatus(req.getStatus());
        project.setBudget(req.getBudget());
        project.setStartDate(req.getStartDate());
        project.setDeadline(req.getDeadline());
        project = projectRepository.save(project);

        auditService.log(project.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PM_PROJECT_UPDATED", "PROJECT", project.getId(),
                "Updated project '" + project.getName() + "' (status=" + project.getStatus() + ")", null);
        return toProjectSummary(project, LocalDate.now(ZoneOffset.UTC));
    }

    // --- External Project Requests ---

    @Transactional(readOnly = true)
    public List<ProjectRequestResponse> listSentRequests(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        return requestRepository.findBySenderOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .map(this::toRequestResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<ProjectRequestResponse> listReceivedRequests(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        return requestRepository.findByRecipientOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .map(this::toRequestResponse).toList();
    }

    @Transactional
    public ProjectRequestResponse sendRequest(UUID orgId, CreateProjectRequestDto dto) {
        orgAccessService.requireManagerOrAdmin(orgId);
        UUID userId = SecurityUtils.currentUserId();

        if (dto.getRequestType() == ProjectRequestType.ORG_TO_ORG) {
            if (dto.getRecipientOrganizationId() == null) {
                throw ApiException.badRequest("Recipient organization is required for ORG_TO_ORG requests");
            }
            if (dto.getRecipientOrganizationId().equals(orgId)) {
                throw ApiException.badRequest("Cannot send an external project request to your own organization");
            }
            if (!organizationRepository.existsById(dto.getRecipientOrganizationId())) {
                throw ApiException.notFound("Recipient organization not found");
            }
        } else if (dto.getRequestType() == ProjectRequestType.ORG_TO_CLIENT) {
            if (dto.getRecipientClientUserId() == null) {
                throw ApiException.badRequest("Recipient client is required for ORG_TO_CLIENT proposals");
            }
            if (!clientAccessRepository.existsByOrganizationIdAndClientUserIdAndStatus(
                    orgId, dto.getRecipientClientUserId(), ClientAccessStatus.APPROVED)) {
                throw ApiException.badRequest("Client access is not approved for this organization");
            }
        } else {
            throw ApiException.badRequest("Project Managers can only create ORG_TO_ORG or ORG_TO_CLIENT requests");
        }

        ProjectRequest req = ProjectRequest.builder()
                .requestType(dto.getRequestType())
                .senderOrganizationId(orgId)
                .senderUserId(userId)
                .recipientOrganizationId(dto.getRecipientOrganizationId())
                .recipientClientUserId(dto.getRecipientClientUserId())
                .title(dto.getTitle().trim())
                .description(dto.getDescription())
                .objectives(dto.getObjectives())
                .priority(dto.getPriority() != null ? dto.getPriority() : Priority.MEDIUM)
                .proposedBudget(dto.getProposedBudget())
                .proposedDeadline(dto.getProposedDeadline())
                .status(ProjectRequestStatus.PENDING)
                .build();
        req = requestRepository.save(req);

        notifyRequestRecipients(req, userId);
        auditService.log(orgId, userId, SecurityUtils.currentUser().getEmail(),
                "PROJECT_REQUEST_SENT", "PROJECT_REQUEST", req.getId(),
                "Sent " + req.getRequestType() + " proposal '" + req.getTitle() + "'", null);
        return toRequestResponse(req);
    }

    @Transactional
    public ProjectRequestResponse acceptRequest(UUID requestId, RequestActionDto dto) {
        ProjectRequest req = requestRepository.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Project request not found"));
        UUID actorId = SecurityUtils.currentUserId();
        requireRecipientAuthority(req, actorId);

        if (req.getStatus() == ProjectRequestStatus.ACCEPTED) {
            throw ApiException.conflict("Request has already been accepted");
        }
        if (req.getStatus() == ProjectRequestStatus.REJECTED || req.getStatus() == ProjectRequestStatus.CANCELLED) {
            throw ApiException.badRequest("Cannot accept a closed request");
        }

        UUID ownerOrgId = req.getRecipientOrganizationId() != null
                ? req.getRecipientOrganizationId()
                : req.getSenderOrganizationId();
        String code = generateUniqueCode(ownerOrgId, req.getTitle());

        Project project = Project.builder()
                .organizationId(ownerOrgId)
                .name(req.getTitle())
                .code(code)
                .description(req.getDescription())
                .objectives(req.getObjectives())
                .priority(req.getPriority() != null ? req.getPriority() : Priority.MEDIUM)
                .status(ProjectStatus.PLANNING)
                .budget(req.getProposedBudget())
                .deadline(req.getProposedDeadline())
                .partnerOrganizationId(req.getRequestType() == ProjectRequestType.ORG_TO_ORG ? req.getSenderOrganizationId() : null)
                .clientUserId(req.getRecipientClientUserId() != null ? req.getRecipientClientUserId()
                        : (req.getRequestType() == ProjectRequestType.CLIENT_TO_ORG ? req.getSenderUserId() : null))
                .progressPercent(0)
                .archived(false)
                .createdBy(actorId)
                .build();
        project = projectRepository.save(project);

        projectMemberRepository.save(ProjectMember.builder()
                .projectId(project.getId())
                .userId(actorId)
                .role(ProjectRole.PROJECT_MANAGER)
                .build());

        req.setStatus(ProjectRequestStatus.ACCEPTED);
        req.setCreatedProjectId(project.getId());
        req.setReviewedBy(actorId);
        req.setReviewedAt(Instant.now());
        if (dto != null && StringUtils.hasText(dto.getNote())) req.setReviewNote(dto.getNote().trim());
        req = requestRepository.save(req);

        notificationService.notify(req.getSenderOrganizationId(), req.getSenderUserId(), actorId,
                NotificationType.PROJECT_REQUEST_UPDATED,
                "Project request accepted: " + req.getTitle(),
                "Your proposal was accepted and project workspace '" + project.getName() + "' has been created.",
                "PROJECT", project.getId());

        auditService.log(ownerOrgId, actorId, SecurityUtils.currentUser().getEmail(),
                "PROJECT_REQUEST_ACCEPTED", "PROJECT_REQUEST", req.getId(),
                "Accepted request and created project '" + project.getName() + "'", null);
        return toRequestResponse(req);
    }

    @Transactional
    public ProjectRequestResponse rejectRequest(UUID requestId, RequestActionDto dto) {
        return transitionReceivedRequest(requestId, ProjectRequestStatus.REJECTED, "PROJECT_REQUEST_REJECTED", dto);
    }

    @Transactional
    public ProjectRequestResponse requestChanges(UUID requestId, RequestActionDto dto) {
        return transitionReceivedRequest(requestId, ProjectRequestStatus.CHANGES_REQUESTED, "PROJECT_REQUEST_CHANGES", dto);
    }

    // --- Team & Members ---

    @Transactional(readOnly = true)
    public List<TeamWorkloadItem> listTeamWorkload(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<Project> projects = projectRepository.findByOrganizationId(orgId).stream().filter(p -> !p.isArchived()).toList();
        List<UUID> projectIds = projects.stream().map(Project::getId).toList();
        List<Task> tasks = projectIds.isEmpty() ? List.of() : taskRepository.findByProjectIdIn(projectIds);
        return buildTeamWorkload(orgId, projects, tasks);
    }

    @Transactional
    public void addProjectMember(UUID projectId, AddProjectMemberDto dto) {
        Project p = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        if (!orgAccessService.isMember(p.getOrganizationId(), dto.getUserId())) {
            throw ApiException.badRequest("Employee must belong to this organization");
        }
        ProjectRole role = dto.getRole() != null ? dto.getRole() : ProjectRole.EMPLOYEE;
        Optional<ProjectMember> existing = projectMemberRepository.findByProjectIdAndUserId(projectId, dto.getUserId());
        if (existing.isPresent()) {
            existing.get().setRole(role);
            projectMemberRepository.save(existing.get());
        } else {
            projectMemberRepository.save(ProjectMember.builder()
                    .projectId(projectId).userId(dto.getUserId()).role(role).build());
        }
        auditService.log(p.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PM_PROJECT_MEMBER_ADDED", "PROJECT", projectId,
                "Assigned user " + dto.getUserId() + " (" + role + ")", null);
    }

    @Transactional
    public void removeProjectMember(UUID projectId, UUID userId) {
        Project p = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        projectMemberRepository.deleteByProjectIdAndUserId(projectId, userId);
        auditService.log(p.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PM_PROJECT_MEMBER_REMOVED", "PROJECT", projectId, "Removed member " + userId, null);
    }

    // --- Tasks & Review ---

    @Transactional(readOnly = true)
    public List<PmTaskSummary> listTasks(UUID orgId, UUID projectId, TaskStatus status) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<Project> projects = projectRepository.findByOrganizationId(orgId).stream().filter(p -> !p.isArchived()).toList();
        if (projectId != null) {
            projects = projects.stream().filter(p -> p.getId().equals(projectId)).toList();
        }
        if (projects.isEmpty()) return List.of();
        Map<UUID, Project> projectMap = projects.stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        List<Task> tasks = taskRepository.findByProjectIdIn(new ArrayList<>(projectMap.keySet()));
        if (status != null) {
            tasks = tasks.stream().filter(t -> t.getStatus() == status).toList();
        }
        Map<UUID, User> users = loadUsersForTasks(tasks);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return tasks.stream()
                .sorted(Comparator.comparing(Task::getDueDate, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(t -> toTaskSummary(t, projectMap, users, today)).toList();
    }

    @Transactional
    public PmTaskSummary createTask(CreatePmTaskRequest req) {
        Project p = projectRepository.findById(req.getProjectId())
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        if (req.getAssigneeId() != null && !orgAccessService.isMember(p.getOrganizationId(), req.getAssigneeId())) {
            throw ApiException.badRequest("Assignee must belong to the organization");
        }
        UUID actorId = SecurityUtils.currentUserId();
        TaskStatus initialStatus = req.getAssigneeId() != null ? TaskStatus.ASSIGNED : TaskStatus.TODO;
        Task task = Task.builder()
                .organizationId(p.getOrganizationId())
                .projectId(p.getId())
                .title(req.getTitle().trim())
                .description(req.getDescription())
                .assigneeId(req.getAssigneeId())
                .reporterId(actorId)
                .priority(req.getPriority() != null ? req.getPriority() : Priority.MEDIUM)
                .status(initialStatus)
                .startDate(req.getStartDate())
                .dueDate(req.getDueDate())
                .estimatedHours(req.getEstimatedHours())
                .progressPercent(0)
                .build();
        task = taskRepository.save(task);
        recalculateProjectProgress(p.getId());

        if (task.getAssigneeId() != null && !task.getAssigneeId().equals(actorId)) {
            notificationService.notify(p.getOrganizationId(), task.getAssigneeId(), actorId,
                    NotificationType.TASK_ASSIGNED,
                    "New task assigned: " + task.getTitle(),
                    "You were assigned '" + task.getTitle() + "' in " + p.getName(),
                    "TASK", task.getId());
        }
        auditService.log(p.getOrganizationId(), actorId, SecurityUtils.currentUser().getEmail(),
                "PM_TASK_CREATED", "TASK", task.getId(), "Created task '" + task.getTitle() + "'", null);
        return toTaskSummary(task, Map.of(p.getId(), p), loadUsersForTasks(List.of(task)), LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional
    public PmTaskSummary updateTask(UUID taskId, UpdatePmTaskRequest req) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        orgAccessService.requireManagerOrAdmin(task.getOrganizationId());
        if (StringUtils.hasText(req.getTitle())) task.setTitle(req.getTitle().trim());
        if (req.getDescription() != null) task.setDescription(req.getDescription());
        if (req.getAssigneeId() != null) {
            if (!orgAccessService.isMember(task.getOrganizationId(), req.getAssigneeId())) {
                throw ApiException.badRequest("Assignee must belong to the organization");
            }
            task.setAssigneeId(req.getAssigneeId());
        }
        if (req.getPriority() != null) task.setPriority(req.getPriority());
        if (req.getStatus() != null) {
            task.setStatus(req.getStatus());
            if (COMPLETED_TASK_STATUSES.contains(req.getStatus())) {
                task.setCompletedAt(Instant.now());
                task.setProgressPercent(100);
            }
        }
        if (req.getStartDate() != null) task.setStartDate(req.getStartDate());
        if (req.getDueDate() != null) task.setDueDate(req.getDueDate());
        if (req.getProgressPercent() != null) task.setProgressPercent(req.getProgressPercent());
        task = taskRepository.save(task);
        recalculateProjectProgress(task.getProjectId());

        Project p = projectRepository.findById(task.getProjectId()).orElseThrow();
        return toTaskSummary(task, Map.of(p.getId(), p), loadUsersForTasks(List.of(task)), LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional
    public PmTaskSummary reviewTask(UUID taskId, ReviewDecisionRequest req) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("Task not found"));
        orgAccessService.requireManagerOrAdmin(task.getOrganizationId());
        UUID reviewerId = SecurityUtils.currentUserId();

        if (req.getDecision() == ReviewStatus.APPROVED) {
            task.setStatus(TaskStatus.COMPLETED);
            task.setProgressPercent(100);
            task.setCompletedAt(Instant.now());
            task.setRevisionNote(null);
        } else if (req.getDecision() == ReviewStatus.REVISION_REQUIRED) {
            task.setStatus(TaskStatus.REVISION_REQUIRED);
            task.setRevisionNote(req.getComment());
        } else if (req.getDecision() == ReviewStatus.REJECTED) {
            task.setStatus(TaskStatus.TODO);
            task.setRevisionNote(req.getComment());
        } else {
            task.setStatus(TaskStatus.IN_REVIEW);
        }
        task = taskRepository.save(task);
        recalculateProjectProgress(task.getProjectId());

        reviewRepository.save(ProjectReview.builder()
                .organizationId(task.getOrganizationId())
                .projectId(task.getProjectId())
                .taskId(task.getId())
                .reviewerId(reviewerId)
                .decision(req.getDecision())
                .comment(req.getComment())
                .build());

        if (task.getAssigneeId() != null) {
            NotificationType nType = req.getDecision() == ReviewStatus.APPROVED
                    ? NotificationType.TASK_APPROVED
                    : NotificationType.TASK_REVISION_REQUIRED;
            notificationService.notify(task.getOrganizationId(), task.getAssigneeId(), reviewerId, nType,
                    "Task review (" + req.getDecision() + "): " + task.getTitle(),
                    StringUtils.hasText(req.getComment()) ? req.getComment() : "Manager reviewed your submission.",
                    "TASK", task.getId());
        }
        auditService.log(task.getOrganizationId(), reviewerId, SecurityUtils.currentUser().getEmail(),
                "PM_TASK_REVIEWED", "TASK", task.getId(), "Decision: " + req.getDecision(), null);

        Project p = projectRepository.findById(task.getProjectId()).orElseThrow();
        return toTaskSummary(task, Map.of(p.getId(), p), loadUsersForTasks(List.of(task)), LocalDate.now(ZoneOffset.UTC));
    }

    // --- Milestones ---

    @Transactional(readOnly = true)
    public List<MilestoneResponse> listMilestones(UUID projectId) {
        Project p = projectRepository.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return milestoneRepository.findByProjectIdOrderByDueDateAscCreatedAtAsc(projectId).stream()
                .map(m -> toMilestoneResponse(m, p.getName(), today)).toList();
    }

    @Transactional
    public MilestoneResponse createMilestone(UUID projectId, CreateMilestoneRequest req) {
        Project p = projectRepository.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        Milestone m = Milestone.builder()
                .projectId(projectId)
                .title(req.getTitle().trim())
                .description(req.getDescription())
                .dueDate(req.getDueDate())
                .responsibleUserId(req.getResponsibleUserId())
                .mandatory(req.getMandatory() == null || req.getMandatory())
                .status(MilestoneStatus.PENDING)
                .createdBy(SecurityUtils.currentUserId())
                .build();
        m = milestoneRepository.save(m);
        auditService.log(p.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "MILESTONE_CREATED", "PROJECT", projectId, "Created milestone '" + m.getTitle() + "'", null);
        return toMilestoneResponse(m, p.getName(), LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional
    public MilestoneResponse updateMilestone(UUID milestoneId, UpdateMilestoneRequest req) {
        Milestone m = milestoneRepository.findById(milestoneId)
                .orElseThrow(() -> ApiException.notFound("Milestone not found"));
        Project p = projectRepository.findById(m.getProjectId()).orElseThrow();
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());

        if (StringUtils.hasText(req.getTitle())) m.setTitle(req.getTitle().trim());
        if (req.getDescription() != null) m.setDescription(req.getDescription());
        if (req.getDueDate() != null) m.setDueDate(req.getDueDate());
        if (req.getResponsibleUserId() != null) m.setResponsibleUserId(req.getResponsibleUserId());
        if (req.getMandatory() != null) m.setMandatory(req.getMandatory());
        if (req.getStatus() != null) {
            m.setStatus(req.getStatus());
            m.setCompletedAt(req.getStatus() == MilestoneStatus.COMPLETED ? Instant.now() : null);
        }
        m = milestoneRepository.save(m);
        return toMilestoneResponse(m, p.getName(), LocalDate.now(ZoneOffset.UTC));
    }

    // --- Deliverables ---

    @Transactional(readOnly = true)
    public List<DeliverableResponse> listDeliverables(UUID projectId) {
        Project p = projectRepository.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        return deliverableRepository.findByProjectIdOrderByCreatedAtDesc(projectId).stream()
                .map(d -> toDeliverableResponse(d, p.getName())).toList();
    }

    @Transactional
    public DeliverableResponse createDeliverable(UUID projectId, CreateDeliverableRequest req) {
        Project p = projectRepository.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());
        ProjectDeliverable d = ProjectDeliverable.builder()
                .projectId(projectId)
                .milestoneId(req.getMilestoneId())
                .title(req.getTitle().trim())
                .description(req.getDescription())
                .reviewStatus(ReviewStatus.PENDING)
                .build();
        d = deliverableRepository.save(d);
        return toDeliverableResponse(d, p.getName());
    }

    @Transactional
    public DeliverableResponse submitDeliverable(UUID deliverableId, SubmitDeliverableRequest req) {
        ProjectDeliverable d = deliverableRepository.findById(deliverableId)
                .orElseThrow(() -> ApiException.notFound("Deliverable not found"));
        Project p = projectRepository.findById(d.getProjectId()).orElseThrow();
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());

        UUID actorId = SecurityUtils.currentUserId();
        d.setReviewStatus(ReviewStatus.IN_REVIEW);
        d.setSubmittedBy(actorId);
        d.setSubmittedAt(Instant.now());
        d.setSubmissionNote(req != null ? req.getSubmissionNote() : null);
        d = deliverableRepository.save(d);

        reviewRepository.save(ProjectReview.builder()
                .organizationId(p.getOrganizationId())
                .projectId(p.getId())
                .deliverableId(d.getId())
                .reviewerId(actorId)
                .decision(ReviewStatus.IN_REVIEW)
                .comment(d.getSubmissionNote())
                .build());

        if (p.getClientUserId() != null) {
            notificationService.notify(p.getOrganizationId(), p.getClientUserId(), actorId,
                    NotificationType.TASK_SUBMITTED,
                    "Deliverable ready for review: " + d.getTitle(),
                    "Project '" + p.getName() + "' submitted a deliverable for your review.",
                    "PROJECT", p.getId());
        }
        auditService.log(p.getOrganizationId(), actorId, SecurityUtils.currentUser().getEmail(),
                "DELIVERABLE_SUBMITTED", "PROJECT", p.getId(), "Submitted deliverable '" + d.getTitle() + "'", null);
        return toDeliverableResponse(d, p.getName());
    }

    @Transactional
    public DeliverableResponse reviewDeliverable(UUID deliverableId, ReviewDecisionRequest req) {
        ProjectDeliverable d = deliverableRepository.findById(deliverableId)
                .orElseThrow(() -> ApiException.notFound("Deliverable not found"));
        Project p = projectRepository.findById(d.getProjectId()).orElseThrow();
        orgAccessService.requireManagerOrAdmin(p.getOrganizationId());

        UUID reviewerId = SecurityUtils.currentUserId();
        d.setReviewStatus(req.getDecision());
        d.setReviewedBy(reviewerId);
        d.setReviewedAt(Instant.now());
        d.setReviewComment(req.getComment());
        d = deliverableRepository.save(d);

        reviewRepository.save(ProjectReview.builder()
                .organizationId(p.getOrganizationId())
                .projectId(p.getId())
                .deliverableId(d.getId())
                .reviewerId(reviewerId)
                .decision(req.getDecision())
                .comment(req.getComment())
                .build());
        return toDeliverableResponse(d, p.getName());
    }

    // --- Reports, Calendar & Lookups ---

    @Transactional(readOnly = true)
    public PmReportsResponse getReports(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<Project> projects = projectRepository.findByOrganizationId(orgId).stream().filter(p -> !p.isArchived()).toList();
        List<UUID> projectIds = projects.stream().map(Project::getId).toList();
        List<Task> tasks = projectIds.isEmpty() ? List.of() : taskRepository.findByProjectIdIn(projectIds);
        List<Milestone> milestones = projectIds.isEmpty() ? List.of() : milestoneRepository.findByProjectIdInOrderByDueDateAsc(projectIds);
        List<ProjectDeliverable> deliverables = projectIds.isEmpty() ? List.of() : deliverableRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        long completedProjects = projects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count();
        long delayedProjects = projects.stream().filter(p -> isProjectOverdue(p, today)).count();
        long completedTasks = tasks.stream().filter(t -> COMPLETED_TASK_STATUSES.contains(t.getStatus())).count();
        long completedMilestones = milestones.stream().filter(m -> m.getStatus() == MilestoneStatus.COMPLETED).count();
        long approvedDeliverables = deliverables.stream().filter(d -> d.getReviewStatus() == ReviewStatus.APPROVED).count();
        long pendingReviews = tasks.stream().filter(t -> REVIEW_TASK_STATUSES.contains(t.getStatus())).count()
                + deliverables.stream().filter(d -> d.getReviewStatus() == ReviewStatus.IN_REVIEW).count();

        Map<String, Long> projStatus = new LinkedHashMap<>();
        projects.forEach(p -> projStatus.merge(p.getStatus().name(), 1L, Long::sum));
        Map<String, Long> taskStatus = new LinkedHashMap<>();
        tasks.forEach(t -> taskStatus.merge(t.getStatus().name(), 1L, Long::sum));

        return PmReportsResponse.builder()
                .totalProjects(projects.size())
                .activeProjects(projects.stream().filter(p -> p.getStatus() == ProjectStatus.IN_PROGRESS).count())
                .completedProjects(completedProjects)
                .delayedProjects(delayedProjects)
                .totalTasks(tasks.size())
                .completedTasks(completedTasks)
                .taskCompletionRate(tasks.isEmpty() ? 0 : (int) Math.round((completedTasks * 100.0) / tasks.size()))
                .totalMilestones(milestones.size())
                .completedMilestones(completedMilestones)
                .milestoneCompletionRate(milestones.isEmpty() ? 0 : (int) Math.round((completedMilestones * 100.0) / milestones.size()))
                .totalDeliverables(deliverables.size())
                .approvedDeliverables(approvedDeliverables)
                .pendingReviews(pendingReviews)
                .workload(buildTeamWorkload(orgId, projects, tasks))
                .projectsByStatus(projStatus.entrySet().stream().map(e -> new ChartItem(e.getKey(), e.getValue())).toList())
                .tasksByStatus(taskStatus.entrySet().stream().map(e -> new ChartItem(e.getKey(), e.getValue())).toList())
                .build();
    }

    @Transactional(readOnly = true)
    public List<PmDeadlineItem> getCalendar(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<Project> projects = projectRepository.findByOrganizationId(orgId).stream().filter(p -> !p.isArchived()).toList();
        List<UUID> projectIds = projects.stream().map(Project::getId).toList();
        List<Task> tasks = projectIds.isEmpty() ? List.of() : taskRepository.findByProjectIdIn(projectIds);
        List<Milestone> milestones = projectIds.isEmpty() ? List.of() : milestoneRepository.findByProjectIdInOrderByDueDateAsc(projectIds);
        Map<UUID, Project> projectMap = projects.stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        return buildUpcomingDeadlines(projects, tasks, milestones, projectMap, LocalDate.now(ZoneOffset.UTC));
    }

    @Transactional(readOnly = true)
    public List<LookupOption> lookupPartnerOrganizations(UUID currentOrgId) {
        orgAccessService.requireManagerOrAdmin(currentOrgId);
        return organizationRepository.findAll().stream()
                .filter(o -> o.isActive() && !o.getId().equals(currentOrgId))
                .map(o -> new LookupOption(o.getId(), o.getName(), o.getSlug()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LookupOption> lookupApprovedClients(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        List<UUID> clientIds = clientAccessRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .filter(c -> c.getStatus() == ClientAccessStatus.APPROVED)
                .map(ClientOrganizationAccess::getClientUserId)
                .toList();
        return userRepository.findAllById(clientIds).stream()
                .map(u -> new LookupOption(u.getId(), u.getFullName(), u.getEmail()))
                .toList();
    }

    // --- Helpers ---

    private ProjectRequestResponse transitionReceivedRequest(UUID requestId, ProjectRequestStatus next, String action, RequestActionDto dto) {
        ProjectRequest req = requestRepository.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Project request not found"));
        UUID actorId = SecurityUtils.currentUserId();
        requireRecipientAuthority(req, actorId);

        if (req.getStatus() == ProjectRequestStatus.ACCEPTED || req.getStatus() == ProjectRequestStatus.REJECTED) {
            throw ApiException.badRequest("Request is already finalized");
        }
        req.setStatus(next);
        req.setReviewedBy(actorId);
        req.setReviewedAt(Instant.now());
        if (dto != null && StringUtils.hasText(dto.getNote())) req.setReviewNote(dto.getNote().trim());
        req = requestRepository.save(req);

        notificationService.notify(req.getSenderOrganizationId(), req.getSenderUserId(), actorId,
                NotificationType.PROJECT_REQUEST_UPDATED,
                "Request updated (" + next + "): " + req.getTitle(),
                StringUtils.hasText(req.getReviewNote()) ? req.getReviewNote() : "Your project request status changed.",
                "PROJECT_REQUEST", req.getId());

        UUID auditOrg = req.getRecipientOrganizationId() != null ? req.getRecipientOrganizationId() : req.getSenderOrganizationId();
        auditService.log(auditOrg, actorId, SecurityUtils.currentUser().getEmail(),
                action, "PROJECT_REQUEST", req.getId(), "Set status to " + next, null);
        return toRequestResponse(req);
    }

    private void requireRecipientAuthority(ProjectRequest req, UUID actorId) {
        if (SecurityUtils.isSuperAdmin()) return;
        if (req.getRecipientOrganizationId() != null) {
            orgAccessService.requireManagerOrAdmin(req.getRecipientOrganizationId());
            return;
        }
        if (req.getRecipientClientUserId() != null && req.getRecipientClientUserId().equals(actorId)) {
            return;
        }
        throw ApiException.forbidden("You are not authorized to act on this project request");
    }

    private void notifyRequestRecipients(ProjectRequest req, UUID actorId) {
        if (req.getRecipientOrganizationId() != null) {
            orgMemberRepository.findByOrganizationId(req.getRecipientOrganizationId()).stream()
                    .filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN || m.getRole() == OrgRole.PROJECT_MANAGER || m.getRole() == OrgRole.CEO)
                    .forEach(m -> notificationService.notify(req.getRecipientOrganizationId(), m.getUserId(), actorId,
                            NotificationType.PROJECT_REQUEST,
                            "New project request: " + req.getTitle(),
                            "You received a new external project proposal.",
                            "PROJECT_REQUEST", req.getId()));
        } else if (req.getRecipientClientUserId() != null) {
            notificationService.notify(req.getSenderOrganizationId(), req.getRecipientClientUserId(), actorId,
                    NotificationType.PROJECT_REQUEST,
                    "New project proposal: " + req.getTitle(),
                    "You received a new project proposal for review.",
                    "PROJECT_REQUEST", req.getId());
        }
    }

    private String generateUniqueCode(UUID orgId, String title) {
        String base = title.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        if (base.length() > 6) base = base.substring(0, 6);
        if (base.isBlank()) base = "PRJ";
        String candidate = base + "-" + (100 + new Random().nextInt(899));
        while (projectRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, candidate)) {
            candidate = base + "-" + (100 + new Random().nextInt(899));
        }
        return candidate;
    }

    private void recalculateProjectProgress(UUID projectId) {
        long total = taskRepository.countByProjectId(projectId);
        if (total == 0) {
            projectService.updateProgress(projectId, 0);
            return;
        }
        long done = taskRepository.countByProjectIdAndStatusIn(projectId, new ArrayList<>(COMPLETED_TASK_STATUSES));
        projectService.updateProgress(projectId, (int) Math.round((done * 100.0) / total));
    }

    private List<TeamWorkloadItem> buildTeamWorkload(UUID orgId, List<Project> projects, List<Task> tasks) {
        List<OrganizationMember> members = orgMemberRepository.findByOrganizationId(orgId);
        Map<UUID, User> users = userRepository.findAllById(members.stream().map(OrganizationMember::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        List<UUID> projectIds = projects.stream().map(Project::getId).toList();
        Map<UUID, Long> projCount = new HashMap<>();
        for (UUID pid : projectIds) {
            projectMemberRepository.findByProjectId(pid).forEach(pm -> projCount.merge(pm.getUserId(), 1L, Long::sum));
        }
        return members.stream().map(m -> {
            User u = users.get(m.getUserId());
            List<Task> userTasks = tasks.stream().filter(t -> m.getUserId().equals(t.getAssigneeId())).toList();
            return TeamWorkloadItem.builder()
                    .userId(m.getUserId())
                    .fullName(u != null ? u.getFullName() : "Member")
                    .email(u != null ? u.getEmail() : "")
                    .jobTitle(u != null ? u.getJobTitle() : null)
                    .orgRole(m.getRole())
                    .assignedProjects(projCount.getOrDefault(m.getUserId(), 0L))
                    .openTasks(userTasks.stream().filter(t -> !COMPLETED_TASK_STATUSES.contains(t.getStatus())).count())
                    .inProgressTasks(userTasks.stream().filter(t -> t.getStatus() == TaskStatus.IN_PROGRESS).count())
                    .blockedTasks(userTasks.stream().filter(t -> t.getStatus() == TaskStatus.BLOCKED).count())
                    .completedTasks(userTasks.stream().filter(t -> COMPLETED_TASK_STATUSES.contains(t.getStatus())).count())
                    .build();
        }).toList();
    }

    private List<PmDeadlineItem> buildUpcomingDeadlines(List<Project> projects, List<Task> tasks,
                                                          List<Milestone> milestones, Map<UUID, Project> projectMap, LocalDate today) {
        List<PmDeadlineItem> list = new ArrayList<>();
        for (Project p : projects) {
            if (p.getDeadline() != null && p.getStatus() != ProjectStatus.COMPLETED) {
                list.add(new PmDeadlineItem(p.getId(), p.getId(), p.getName(), p.getName(), "PROJECT",
                        p.getDeadline(), p.getDeadline().isBefore(today), p.getStatus().name()));
            }
        }
        for (Milestone m : milestones) {
            if (m.getDueDate() != null && m.getStatus() != MilestoneStatus.COMPLETED && m.getStatus() != MilestoneStatus.CANCELLED) {
                Project p = projectMap.get(m.getProjectId());
                list.add(new PmDeadlineItem(m.getId(), m.getProjectId(), p != null ? p.getName() : "Project",
                        m.getTitle(), "MILESTONE", m.getDueDate(), m.getDueDate().isBefore(today), m.getStatus().name()));
            }
        }
        for (Task t : tasks) {
            if (t.getDueDate() != null && !COMPLETED_TASK_STATUSES.contains(t.getStatus())) {
                Project p = projectMap.get(t.getProjectId());
                list.add(new PmDeadlineItem(t.getId(), t.getProjectId(), p != null ? p.getName() : "Project",
                        t.getTitle(), "TASK", t.getDueDate(), t.getDueDate().isBefore(today), t.getStatus().name()));
            }
        }
        list.sort(Comparator.comparing(PmDeadlineItem::getDate));
        return list;
    }

    private PmProjectSummary toProjectSummary(Project p, LocalDate today) {
        String partnerName = p.getPartnerOrganizationId() != null
                ? organizationRepository.findById(p.getPartnerOrganizationId()).map(Organization::getName).orElse(null)
                : null;
        String clientName = p.getClientUserId() != null
                ? userRepository.findById(p.getClientUserId()).map(User::getFullName).orElse(null)
                : null;
        return PmProjectSummary.builder()
                .id(p.getId())
                .organizationId(p.getOrganizationId())
                .name(p.getName())
                .code(p.getCode())
                .description(p.getDescription())
                .objectives(p.getObjectives())
                .status(p.getStatus())
                .priority(p.getPriority())
                .budget(p.getBudget())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .progressPercent(p.getProgressPercent())
                .partnerOrganizationId(p.getPartnerOrganizationId())
                .partnerOrganizationName(partnerName)
                .clientUserId(p.getClientUserId())
                .clientName(clientName)
                .memberCount(projectMemberRepository.countByProjectId(p.getId()))
                .taskCount(taskRepository.countByProjectId(p.getId()))
                .completedTaskCount(taskRepository.countByProjectIdAndStatusIn(p.getId(), new ArrayList<>(COMPLETED_TASK_STATUSES)))
                .milestoneCount(milestoneRepository.countByProjectId(p.getId()))
                .completedMilestoneCount(milestoneRepository.countByProjectIdAndStatus(p.getId(), MilestoneStatus.COMPLETED))
                .overdue(isProjectOverdue(p, today))
                .updatedAt(p.getUpdatedAt())
                .build();
    }

    private ProjectRequestResponse toRequestResponse(ProjectRequest r) {
        String senderOrg = r.getSenderOrganizationId() != null
                ? organizationRepository.findById(r.getSenderOrganizationId()).map(Organization::getName).orElse(null) : null;
        String recOrg = r.getRecipientOrganizationId() != null
                ? organizationRepository.findById(r.getRecipientOrganizationId()).map(Organization::getName).orElse(null) : null;
        String senderUser = userRepository.findById(r.getSenderUserId()).map(User::getFullName).orElse("User");
        String recClient = r.getRecipientClientUserId() != null
                ? userRepository.findById(r.getRecipientClientUserId()).map(User::getFullName).orElse(null) : null;
        return ProjectRequestResponse.builder()
                .id(r.getId())
                .requestType(r.getRequestType())
                .senderOrganizationId(r.getSenderOrganizationId())
                .senderOrganizationName(senderOrg)
                .senderUserId(r.getSenderUserId())
                .senderUserName(senderUser)
                .recipientOrganizationId(r.getRecipientOrganizationId())
                .recipientOrganizationName(recOrg)
                .recipientClientUserId(r.getRecipientClientUserId())
                .recipientClientName(recClient)
                .title(r.getTitle())
                .description(r.getDescription())
                .objectives(r.getObjectives())
                .priority(r.getPriority())
                .proposedBudget(r.getProposedBudget())
                .proposedDeadline(r.getProposedDeadline())
                .status(r.getStatus())
                .reviewNote(r.getReviewNote())
                .createdProjectId(r.getCreatedProjectId())
                .reviewedAt(r.getReviewedAt())
                .createdAt(r.getCreatedAt())
                .updatedAt(r.getUpdatedAt())
                .build();
    }

    private PmTaskSummary toTaskSummary(Task t, Map<UUID, Project> projectMap, Map<UUID, User> users, LocalDate today) {
        Project p = projectMap.get(t.getProjectId());
        User assignee = t.getAssigneeId() != null ? users.get(t.getAssigneeId()) : null;
        boolean overdue = !COMPLETED_TASK_STATUSES.contains(t.getStatus()) && t.getDueDate() != null && t.getDueDate().isBefore(today);
        return PmTaskSummary.builder()
                .id(t.getId())
                .projectId(t.getProjectId())
                .projectName(p != null ? p.getName() : "Project")
                .title(t.getTitle())
                .description(t.getDescription())
                .status(t.getStatus())
                .priority(t.getPriority())
                .assigneeId(t.getAssigneeId())
                .assigneeName(assignee != null ? assignee.getFullName() : "Unassigned")
                .startDate(t.getStartDate())
                .dueDate(t.getDueDate())
                .progressPercent(COMPLETED_TASK_STATUSES.contains(t.getStatus()) ? 100 : t.getProgressPercent())
                .blockerReason(t.getBlockerReason())
                .submissionNote(t.getSubmissionNote())
                .revisionNote(t.getRevisionNote())
                .submittedAt(t.getSubmittedAt())
                .overdue(overdue)
                .build();
    }

    private MilestoneResponse toMilestoneResponse(Milestone m, String projectName, LocalDate today) {
        String respName = m.getResponsibleUserId() != null
                ? userRepository.findById(m.getResponsibleUserId()).map(User::getFullName).orElse(null) : null;
        boolean delayed = m.getStatus() != MilestoneStatus.COMPLETED && m.getStatus() != MilestoneStatus.CANCELLED
                && m.getDueDate() != null && m.getDueDate().isBefore(today);
        return MilestoneResponse.builder()
                .id(m.getId())
                .projectId(m.getProjectId())
                .projectName(projectName)
                .title(m.getTitle())
                .description(m.getDescription())
                .dueDate(m.getDueDate())
                .responsibleUserId(m.getResponsibleUserId())
                .responsibleName(respName)
                .mandatory(m.isMandatory())
                .status(m.getStatus())
                .delayed(delayed)
                .completedAt(m.getCompletedAt())
                .build();
    }

    private DeliverableResponse toDeliverableResponse(ProjectDeliverable d, String projectName) {
        String subBy = d.getSubmittedBy() != null ? userRepository.findById(d.getSubmittedBy()).map(User::getFullName).orElse(null) : null;
        String revBy = d.getReviewedBy() != null ? userRepository.findById(d.getReviewedBy()).map(User::getFullName).orElse(null) : null;
        List<ReviewHistoryItem> reviews = reviewRepository.findByDeliverableIdOrderByCreatedAtDesc(d.getId()).stream()
                .map(r -> new ReviewHistoryItem(
                        r.getId(),
                        r.getReviewerId() != null ? userRepository.findById(r.getReviewerId()).map(User::getFullName).orElse("Reviewer") : "Reviewer",
                        r.getDecision(),
                        r.getComment(),
                        r.getCreatedAt()))
                .toList();
        return DeliverableResponse.builder()
                .id(d.getId())
                .projectId(d.getProjectId())
                .projectName(projectName)
                .milestoneId(d.getMilestoneId())
                .title(d.getTitle())
                .description(d.getDescription())
                .submissionNote(d.getSubmissionNote())
                .reviewStatus(d.getReviewStatus())
                .submittedByName(subBy)
                .submittedAt(d.getSubmittedAt())
                .reviewedByName(revBy)
                .reviewedAt(d.getReviewedAt())
                .reviewComment(d.getReviewComment())
                .reviews(reviews)
                .build();
    }

    private Map<UUID, User> loadUsersForTasks(List<Task> tasks) {
        Set<UUID> ids = new HashSet<>();
        for (Task t : tasks) {
            if (t.getAssigneeId() != null) ids.add(t.getAssigneeId());
            if (t.getReporterId() != null) ids.add(t.getReporterId());
        }
        return ids.isEmpty() ? Map.of() : userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private boolean isProjectOverdue(Project p, LocalDate today) {
        return p.getDeadline() != null
                && p.getDeadline().isBefore(today)
                && p.getStatus() != ProjectStatus.COMPLETED
                && p.getStatus() != ProjectStatus.CANCELLED
                && p.getStatus() != ProjectStatus.ARCHIVED;
    }
}
