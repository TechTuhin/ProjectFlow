package com.projectflow.admin;

import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.ClientAccessStatus;
import com.projectflow.common.Enums.JoinRequestStatus;
import com.projectflow.common.Enums.OrgRole;
import com.projectflow.common.Enums.ProjectStatus;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.Enums.TaskStatus;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.SecurityUtils;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserDtos.UserResponse;
import com.projectflow.user.UserRepository;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository organizationMemberRepository;
    private final OrganizationInvitationRepository invitationRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final EmployeeJoinRequestRepository joinRequestRepository;
    private final DepartmentRepository departmentRepository;
    private final TeamRepository teamRepository;
    private final OrganizationAccessService orgAccessService;
    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public DashboardSummary getUserDashboard(UUID orgId) {
        orgAccessService.requireMembership(orgId);
        return buildOrgSummary(orgId, null);
    }

    @Transactional(readOnly = true)
    public DashboardSummary getOrgAdminDashboard(UUID orgId) {
        OrgRole effectiveRole = orgAccessService.requireOrgAdminOrCeo(orgId);
        return buildOrgSummary(orgId, effectiveRole);
    }

    @Transactional(readOnly = true)
    public DashboardSummary getSuperAdminDashboard() {
        long totalUsers = userRepository.count();
        long activeOrgs = organizationRepository.countByActiveTrue();
        long totalProjects = projectRepository.count();
        long completedProjects = projectRepository.countByStatus(ProjectStatus.COMPLETED);
        long pendingTasks = taskRepository.countByStatusNot(TaskStatus.DONE);
        long completedTasks = taskRepository.countByStatus(TaskStatus.DONE);

        List<NameValueMetric> tasksByStatus = List.of(
                new NameValueMetric("TODO", taskRepository.countByStatus(TaskStatus.TODO)),
                new NameValueMetric("IN_PROGRESS", taskRepository.countByStatus(TaskStatus.IN_PROGRESS)),
                new NameValueMetric("IN_REVIEW", taskRepository.countByStatus(TaskStatus.IN_REVIEW)),
                new NameValueMetric("DONE", completedTasks)
        );

        List<NameValueMetric> projectsByStatus = List.of(
                new NameValueMetric("PLANNING", projectRepository.countByStatus(ProjectStatus.PLANNING)),
                new NameValueMetric("IN_PROGRESS", projectRepository.countByStatus(ProjectStatus.IN_PROGRESS)),
                new NameValueMetric("ON_HOLD", projectRepository.countByStatus(ProjectStatus.ON_HOLD)),
                new NameValueMetric("COMPLETED", completedProjects),
                new NameValueMetric("ARCHIVED", projectRepository.countByStatus(ProjectStatus.ARCHIVED))
        );

        return DashboardSummary.builder()
                .totalUsers(totalUsers)
                .activeOrganizations(activeOrgs)
                .totalProjects(totalProjects)
                .completedProjects(completedProjects)
                .pendingTasks(pendingTasks)
                .completedTasks(completedTasks)
                .tasksByStatus(tasksByStatus)
                .projectsByStatus(projectsByStatus)
                .projectPerformance(List.of())
                .recentLogs(auditService.findAll(PageRequest.of(0, 15)).getContent())
                .build();
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> getOrgAuditLogs(UUID orgId, Pageable pageable) {
        orgAccessService.requireOrgAdminOrCeo(orgId);
        return PageResponse.from(auditService.findByOrganization(orgId, pageable));
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> getAllAuditLogs(Pageable pageable) {
        return PageResponse.from(auditService.findAll(pageable));
    }

    @Transactional
    public long clearAllAuditLogs(UUID actorId, String actorEmail, String ipAddress) {
        return auditService.clearAllLogs(actorId, actorEmail, ipAddress);
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> listAllUsers(String search, Pageable pageable) {
        String trimmed = search == null ? "" : search.trim();
        Page<User> page;
        if (!trimmed.isEmpty()) {
            page = userRepository.findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(trimmed, trimmed, pageable);
        } else {
            page = userRepository.findAll(pageable);
        }
        return PageResponse.from(page.map(UserResponse::from));
    }

    @Transactional
    public UserResponse updateUserStatus(UUID userId, boolean active, Role role) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        user.setActive(active);
        if (role != null) {
            user.setRole(role);
        }
        user = userRepository.save(user);
        auditService.log(null, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ADMIN_USER_UPDATED", "USER", userId,
                "Set active=" + active + ", role=" + user.getRole(), null);
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public List<OrgAdminRow> listAllOrganizations() {
        return organizationRepository.findAll().stream()
                .sorted(Comparator.comparing(Organization::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::toOrgAdminRow)
                .toList();
    }

    @Transactional(readOnly = true)
    public OrgAdminDetailResponse getOrganizationDetail(UUID orgId) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));

        List<OrganizationMember> members = organizationMemberRepository.findByOrganizationId(orgId);
        Map<UUID, User> users = userRepository.findAllById(
                        members.stream().map(OrganizationMember::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));

        OrganizationMember ceoMember = members.stream()
                .filter(m -> m.getRole() == OrgRole.CEO)
                .findFirst().orElse(null);
        User ceoUser = ceoMember != null ? users.get(ceoMember.getUserId()) : null;

        List<OrgDetailMember> memberRows = members.stream()
                .map(m -> {
                    User u = users.get(m.getUserId());
                    return OrgDetailMember.builder()
                            .userId(m.getUserId())
                            .fullName(u != null ? u.getFullName() : "Unknown")
                            .email(u != null ? u.getEmail() : "")
                            .role(m.getRole() != null ? m.getRole().name() : "EMPLOYEE")
                            .jobTitle(u != null ? u.getJobTitle() : null)
                            .department(u != null ? u.getDepartment() : null)
                            .joinedAt(m.getJoinedAt())
                            .build();
                })
                .sorted(Comparator.comparing(OrgDetailMember::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();

        List<Project> orgProjects = projectRepository.findByOrganizationId(orgId);
        List<OrgDetailProject> projectRows = orgProjects.stream()
                .map(p -> OrgDetailProject.builder()
                        .id(p.getId())
                        .name(p.getName())
                        .code(p.getCode())
                        .status(p.getStatus() != null ? p.getStatus().name() : "PLANNING")
                        .priority(p.getPriority() != null ? p.getPriority().name() : "MEDIUM")
                        .progressPercent(p.getProgressPercent())
                        .deadline(p.getDeadline())
                        .taskCount(taskRepository.countByProjectId(p.getId()))
                        .build())
                .toList();

        return OrgAdminDetailResponse.builder()
                .id(org.getId())
                .name(org.getName())
                .slug(org.getSlug())
                .description(org.getDescription())
                .organizationType(org.getOrganizationType())
                .officialEmail(org.getOfficialEmail())
                .phoneNumber(org.getPhoneNumber())
                .country(org.getCountry())
                .state(org.getState())
                .city(org.getCity())
                .businessAddress(org.getBusinessAddress())
                .website(org.getWebsite())
                .logoUrl(org.getLogoUrl())
                .timezone(org.getTimezone())
                .verificationStatus(org.getVerificationStatus() != null ? org.getVerificationStatus().name() : "ACTIVE")
                .active(org.isActive())
                .ceoName(ceoUser != null ? ceoUser.getFullName() : null)
                .ceoEmail(ceoUser != null ? ceoUser.getEmail() : null)
                .memberCount(members.size())
                .projectCount(orgProjects.size())
                .activeProjectCount(orgProjects.stream().filter(p -> !p.isArchived()).count())
                .completedProjectCount(orgProjects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count())
                .departmentCount(departmentRepository.countByOrganizationIdAndArchivedFalse(orgId))
                .teamCount(teamRepository.countByOrganizationId(orgId))
                .pendingJoinRequests(joinRequestRepository.countByOrganizationIdAndStatus(orgId, JoinRequestStatus.PENDING))
                .pendingClientRequests(clientAccessRepository.countByOrganizationIdAndStatus(orgId, ClientAccessStatus.PENDING))
                .createdAt(org.getCreatedAt())
                .updatedAt(org.getUpdatedAt())
                .members(memberRows)
                .projects(projectRows)
                .build();
    }

    @Transactional
    public OrgAdminRow toggleOrganizationStatus(UUID orgId, boolean active) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        org.setActive(active);
        org = organizationRepository.save(org);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ADMIN_ORG_STATUS_CHANGED", "ORGANIZATION", orgId, "Set active=" + active, null);
        return toOrgAdminRow(org);
    }

    private OrgAdminRow toOrgAdminRow(Organization org) {
        UUID orgId = org.getId();
        String ceoName = organizationMemberRepository.findByOrganizationId(orgId).stream()
                .filter(m -> m.getRole() == OrgRole.CEO)
                .findFirst()
                .flatMap(m -> userRepository.findById(m.getUserId()))
                .map(User::getFullName)
                .orElse(null);

        return OrgAdminRow.builder()
                .id(orgId)
                .name(org.getName())
                .slug(org.getSlug())
                .organizationType(org.getOrganizationType())
                .city(org.getCity())
                .state(org.getState())
                .country(org.getCountry())
                .verificationStatus(org.getVerificationStatus() != null ? org.getVerificationStatus().name() : "ACTIVE")
                .ceoName(ceoName)
                .active(org.isActive())
                .memberCount(organizationMemberRepository.countByOrganizationId(orgId))
                .projectCount(projectRepository.countByOrganizationId(orgId))
                .pendingJoinRequests(joinRequestRepository.countByOrganizationIdAndStatus(orgId, JoinRequestStatus.PENDING))
                .createdAt(org.getCreatedAt())
                .build();
    }

    private DashboardSummary buildOrgSummary(UUID orgId, OrgRole effectiveRole) {
        LocalDate today = LocalDate.now();
        Organization org = organizationRepository.findById(orgId).orElse(null);

        long memberCount = organizationMemberRepository.countByOrganizationId(orgId);
        long totalProjects = projectRepository.countByOrganizationId(orgId);
        long activeProjects = projectRepository.countByOrganizationIdAndArchivedFalse(orgId);
        long completedProjects = projectRepository.countByOrganizationIdAndStatus(orgId, ProjectStatus.COMPLETED);
        long overdueProjects = projectRepository.countByOrganizationIdAndArchivedFalseAndDeadlineBeforeAndStatusNotIn(
                orgId, today, List.of(ProjectStatus.COMPLETED, ProjectStatus.ARCHIVED));
        long pendingTasks = taskRepository.countByOrganizationIdAndStatusNot(orgId, TaskStatus.DONE);
        long completedTasks = taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.DONE);
        long tasksAwaitingReview = taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.IN_REVIEW);
        long overdueTasks = taskRepository.countByOrganizationIdAndDueDateBeforeAndStatusNot(orgId, today, TaskStatus.DONE);
        long activeClients = clientAccessRepository.countByOrganizationIdAndStatus(orgId, ClientAccessStatus.APPROVED);
        long pendingClientRequests = clientAccessRepository.countByOrganizationIdAndStatus(orgId, ClientAccessStatus.PENDING);
        long pendingJoinRequests = joinRequestRepository.countByOrganizationIdAndStatus(orgId, JoinRequestStatus.PENDING);
        long pendingInvitations = invitationRepository.countByOrganizationIdAndRevokedFalseAndAcceptedAtIsNullAndExpiresAtAfter(orgId, Instant.now());
        long totalDepartments = departmentRepository.countByOrganizationIdAndArchivedFalse(orgId);
        long totalTeams = teamRepository.countByOrganizationId(orgId);

        List<NameValueMetric> tasksByStatus = List.of(
                new NameValueMetric("TODO", taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.TODO)),
                new NameValueMetric("IN_PROGRESS", taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.IN_PROGRESS)),
                new NameValueMetric("IN_REVIEW", tasksAwaitingReview),
                new NameValueMetric("DONE", completedTasks)
        );

        List<NameValueMetric> projectsByStatus = List.of(
                new NameValueMetric("PLANNING", projectRepository.countByOrganizationIdAndStatus(orgId, ProjectStatus.PLANNING)),
                new NameValueMetric("IN_PROGRESS", projectRepository.countByOrganizationIdAndStatus(orgId, ProjectStatus.IN_PROGRESS)),
                new NameValueMetric("ON_HOLD", projectRepository.countByOrganizationIdAndStatus(orgId, ProjectStatus.ON_HOLD)),
                new NameValueMetric("COMPLETED", completedProjects),
                new NameValueMetric("ARCHIVED", projectRepository.countByOrganizationIdAndStatus(orgId, ProjectStatus.ARCHIVED))
        );

        List<ProjectPerformanceRow> perf = projectRepository.findByOrganizationId(orgId).stream()
                .filter(p -> !p.isArchived())
                .limit(12)
                .map((Project p) -> ProjectPerformanceRow.builder()
                        .projectId(p.getId())
                        .name(p.getName())
                        .code(p.getCode())
                        .status(p.getStatus().name())
                        .deadline(p.getDeadline())
                        .progressPercent(p.getProgressPercent())
                        .totalTasks(taskRepository.countByProjectId(p.getId()))
                        .doneTasks(taskRepository.countByProjectIdAndStatus(p.getId(), TaskStatus.DONE))
                        .build())
                .toList();

        List<UpcomingDeadlineRow> deadlines = projectRepository
                .findTop8ByOrganizationIdAndArchivedFalseAndDeadlineIsNotNullOrderByDeadlineAsc(orgId).stream()
                .map(p -> UpcomingDeadlineRow.builder()
                        .projectId(p.getId())
                        .name(p.getName())
                        .code(p.getCode())
                        .status(p.getStatus().name())
                        .deadline(p.getDeadline())
                        .overdue(p.getDeadline().isBefore(today) && p.getStatus() != ProjectStatus.COMPLETED)
                        .progressPercent(p.getProgressPercent())
                        .build())
                .toList();

        boolean profileComplete = org != null && org.getDescription() != null && !org.getDescription().isBlank();
        List<SetupChecklistItem> setupChecklist = List.of(
                new SetupChecklistItem("Complete organization profile & timezone", profileComplete, "settings"),
                new SetupChecklistItem("Create at least one department", totalDepartments > 0, "departments"),
                new SetupChecklistItem("Create a team for delivery", totalTeams > 0, "teams"),
                new SetupChecklistItem("Invite employees or team members", memberCount > 1 || pendingInvitations > 0, "employees"),
                new SetupChecklistItem("Launch your first project", totalProjects > 0, "projects")
        );

        return DashboardSummary.builder()
                .effectiveRole(effectiveRole != null ? effectiveRole.name() : null)
                .totalUsers(memberCount)
                .activeOrganizations(1)
                .totalProjects(totalProjects)
                .activeProjects(activeProjects)
                .completedProjects(completedProjects)
                .overdueProjects(overdueProjects)
                .pendingTasks(pendingTasks)
                .completedTasks(completedTasks)
                .tasksAwaitingReview(tasksAwaitingReview)
                .overdueTasks(overdueTasks)
                .activeClients(activeClients)
                .pendingClientRequests(pendingClientRequests)
                .pendingJoinRequests(pendingJoinRequests)
                .pendingInvitations(pendingInvitations)
                .totalDepartments(totalDepartments)
                .totalTeams(totalTeams)
                .tasksByStatus(tasksByStatus)
                .projectsByStatus(projectsByStatus)
                .projectPerformance(perf)
                .upcomingDeadlines(deadlines)
                .setupChecklist(setupChecklist)
                .recentLogs(auditService.findByOrganization(orgId, PageRequest.of(0, 12)).getContent())
                .build();
    }

    // --- DTOs ---

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DashboardSummary {
        private String effectiveRole;
        private long totalUsers;
        private long activeOrganizations;
        private long totalProjects;
        private long activeProjects;
        private long completedProjects;
        private long overdueProjects;
        private long pendingTasks;
        private long completedTasks;
        private long tasksAwaitingReview;
        private long overdueTasks;
        private long activeClients;
        private long pendingClientRequests;
        private long pendingJoinRequests;
        private long pendingInvitations;
        private long totalDepartments;
        private long totalTeams;
        private List<NameValueMetric> tasksByStatus;
        private List<NameValueMetric> projectsByStatus;
        private List<ProjectPerformanceRow> projectPerformance;
        private List<UpcomingDeadlineRow> upcomingDeadlines;
        private List<SetupChecklistItem> setupChecklist;
        private List<AuditLogResponse> recentLogs;
    }

    @Data
    @AllArgsConstructor
    public static class NameValueMetric {
        private String name;
        private long value;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProjectPerformanceRow {
        private UUID projectId;
        private String name;
        private String code;
        private String status;
        private LocalDate deadline;
        private int progressPercent;
        private long totalTasks;
        private long doneTasks;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpcomingDeadlineRow {
        private UUID projectId;
        private String name;
        private String code;
        private String status;
        private LocalDate deadline;
        private boolean overdue;
        private int progressPercent;
    }

    @Data
    @AllArgsConstructor
    public static class SetupChecklistItem {
        private String label;
        private boolean completed;
        private String targetTab;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrgAdminRow {
        private UUID id;
        private String name;
        private String slug;
        private String organizationType;
        private String city;
        private String state;
        private String country;
        private String verificationStatus;
        private String ceoName;
        private boolean active;
        private long memberCount;
        private long projectCount;
        private long pendingJoinRequests;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrgAdminDetailResponse {
        private UUID id;
        private String name;
        private String slug;
        private String description;
        private String organizationType;
        private String officialEmail;
        private String phoneNumber;
        private String country;
        private String state;
        private String city;
        private String businessAddress;
        private String website;
        private String logoUrl;
        private String timezone;
        private String verificationStatus;
        private boolean active;
        private String ceoName;
        private String ceoEmail;
        private long memberCount;
        private long projectCount;
        private long activeProjectCount;
        private long completedProjectCount;
        private long departmentCount;
        private long teamCount;
        private long pendingJoinRequests;
        private long pendingClientRequests;
        private Instant createdAt;
        private Instant updatedAt;
        private List<OrgDetailMember> members;
        private List<OrgDetailProject> projects;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrgDetailMember {
        private UUID userId;
        private String fullName;
        private String email;
        private String role;
        private String jobTitle;
        private String department;
        private Instant joinedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrgDetailProject {
        private UUID id;
        private String name;
        private String code;
        private String status;
        private String priority;
        private int progressPercent;
        private LocalDate deadline;
        private long taskCount;
    }

    @Data
    public static class UpdateUserAdminRequest {
        private boolean active = true;
        private Role role;
    }
}
