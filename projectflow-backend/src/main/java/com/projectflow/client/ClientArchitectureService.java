package com.projectflow.client;

import com.projectflow.audit.AuditService;
import com.projectflow.common.Enums.*;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.SecurityUtils;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClientArchitectureService {

    private final ClientProfileRepository clientProfileRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final MonthlyReportRepository monthlyReportRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository orgMemberRepository;
    private final OrganizationAccessService orgAccessService;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    // ---------------------------------------------------------
    // SUPER ADMIN: First-Time Client Access Approvals
    // ---------------------------------------------------------
    @Transactional(readOnly = true)
    public List<ClientApprovalRow> listClientApprovals() {
        List<ClientProfile> profiles = clientProfileRepository.findAllByOrderByCreatedAtDesc();
        if (profiles.isEmpty()) return List.of();
        Map<UUID, User> users = userRepository.findAllById(
                        profiles.stream().map(ClientProfile::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));

        return profiles.stream().map(cp -> {
            User u = users.get(cp.getUserId());
            long connectedCount = clientAccessRepository.findAll().stream()
                    .filter(a -> a.getClientUserId().equals(cp.getUserId()) && a.getStatus() == ClientAccessStatus.APPROVED)
                    .count();
            return ClientApprovalRow.builder()
                    .id(cp.getId())
                    .userId(cp.getUserId())
                    .fullName(u != null ? u.getFullName() : "Unknown")
                    .email(u != null ? u.getEmail() : "")
                    .companyName(cp.getCompanyName() != null ? cp.getCompanyName() : (u != null ? u.getCompanyName() : null))
                    .phoneNumber(cp.getPhoneNumber())
                    .country(cp.getCountry())
                    .approvalStatus(cp.getApprovalStatus())
                    .reviewNote(cp.getReviewNote())
                    .connectedOrgCount(connectedCount)
                    .approvedAt(cp.getApprovedAt())
                    .createdAt(cp.getCreatedAt())
                    .build();
        }).toList();
    }

    @Transactional
    public ClientApprovalRow reviewClientApproval(UUID profileId, String newStatus, String note) {
        if (!Set.of("APPROVED", "REJECTED", "SUSPENDED").contains(newStatus)) {
            throw ApiException.badRequest("Invalid approval status");
        }
        ClientProfile profile = clientProfileRepository.findById(profileId)
                .orElseThrow(() -> ApiException.notFound("Client profile not found"));
        UUID reviewerId = SecurityUtils.currentUserId();
        profile.setApprovalStatus(newStatus);
        profile.setApprovedBy(reviewerId);
        profile.setReviewNote(StringUtils.hasText(note) ? note.trim() : null);
        if ("APPROVED".equals(newStatus)) {
            profile.setApprovedAt(Instant.now());
        }
        profile = clientProfileRepository.save(profile);

        notificationService.notify(null, profile.getUserId(), reviewerId,
                NotificationType.CLIENT_ACCESS_APPROVED,
                "Client Portal Account " + ("APPROVED".equals(newStatus) ? "Approved" : "Updated"),
                "APPROVED".equals(newStatus)
                        ? "Your Client Portal account has been approved by Super Admin. You can now connect with organizations."
                        : "Your Client Portal account status was set to " + newStatus + (StringUtils.hasText(note) ? " — " + note.trim() : ""),
                "CLIENT_PROFILE", profile.getId());

        auditService.log(null, reviewerId, SecurityUtils.currentUser().getEmail(),
                "ADMIN_CLIENT_" + newStatus, "CLIENT_PROFILE", profile.getId(),
                "Set client approval status=" + newStatus + (StringUtils.hasText(note) ? " (" + note.trim() + ")" : ""),
                null);

        User u = userRepository.findById(profile.getUserId()).orElse(null);
        return ClientApprovalRow.builder()
                .id(profile.getId())
                .userId(profile.getUserId())
                .fullName(u != null ? u.getFullName() : "Unknown")
                .email(u != null ? u.getEmail() : "")
                .companyName(profile.getCompanyName())
                .phoneNumber(profile.getPhoneNumber())
                .country(profile.getCountry())
                .approvalStatus(profile.getApprovalStatus())
                .reviewNote(profile.getReviewNote())
                .approvedAt(profile.getApprovedAt())
                .createdAt(profile.getCreatedAt())
                .build();
    }

    // ---------------------------------------------------------
    // CLIENT PORTAL: Approval Status & Multi-Org Connections (Workflow E)
    // ---------------------------------------------------------
    @Transactional(readOnly = true)
    public ClientApprovalStatusResponse getMyApprovalStatus() {
        UUID userId = SecurityUtils.currentUserId();
        ClientProfile cp = clientProfileRepository.findByUserId(userId).orElse(null);
        long connectedCount = clientAccessRepository.findAll().stream()
                .filter(a -> a.getClientUserId().equals(userId) && a.getStatus() == ClientAccessStatus.APPROVED)
                .count();
        long pendingCount = clientAccessRepository.findAll().stream()
                .filter(a -> a.getClientUserId().equals(userId) && a.getStatus() == ClientAccessStatus.PENDING)
                .count();
        return ClientApprovalStatusResponse.builder()
                .approvalStatus(cp != null ? cp.getApprovalStatus() : "APPROVED")
                .reviewNote(cp != null ? cp.getReviewNote() : null)
                .approvedAt(cp != null ? cp.getApprovedAt() : null)
                .connectedOrgCount(connectedCount)
                .pendingOrgCount(pendingCount)
                .build();
    }

    @Transactional(readOnly = true)
    public List<ClientConnectionRow> listMyConnections() {
        UUID userId = SecurityUtils.currentUserId();
        List<ClientOrganizationAccess> list = clientAccessRepository.findAll().stream()
                .filter(a -> a.getClientUserId().equals(userId))
                .sorted(Comparator.comparing(ClientOrganizationAccess::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        if (list.isEmpty()) return List.of();
        Map<UUID, Organization> orgs = organizationRepository.findAllById(
                        list.stream().map(ClientOrganizationAccess::getOrganizationId).toList())
                .stream().collect(Collectors.toMap(Organization::getId, Function.identity()));

        return list.stream().map(a -> {
            Organization o = orgs.get(a.getOrganizationId());
            return ClientConnectionRow.builder()
                    .id(a.getId())
                    .organizationId(a.getOrganizationId())
                    .organizationName(o != null ? o.getName() : "Organization")
                    .organizationType(o != null ? o.getOrganizationType() : null)
                    .country(o != null ? o.getCountry() : null)
                    .status(a.getStatus().name())
                    .requestNote(a.getRequestNote())
                    .approvedAt(a.getApprovedAt())
                    .createdAt(a.getCreatedAt())
                    .build();
        }).toList();
    }

    @Transactional
    public ClientConnectionRow requestConnection(UUID organizationId, String note) {
        User client = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.unauthorized("User not found"));

        // Enforce first-time Super Admin approval when a ClientProfile exists
        clientProfileRepository.findByUserId(client.getId()).ifPresent(cp -> {
            if (!"APPROVED".equals(cp.getApprovalStatus())) {
                throw ApiException.forbidden(
                        "Your Client Portal account is awaiting Super Admin approval (current status: " + cp.getApprovalStatus() + ").");
            }
        });

        Organization org = organizationRepository.findById(organizationId)
                .filter(Organization::isActive)
                .orElseThrow(() -> ApiException.notFound("Active organization not found"));

        if (clientAccessRepository.findByOrganizationIdAndClientUserId(org.getId(), client.getId()).isPresent()) {
            throw ApiException.conflict("You have already requested or established a connection with " + org.getName());
        }

        ClientOrganizationAccess access = clientAccessRepository.save(ClientOrganizationAccess.builder()
                .organizationId(org.getId())
                .clientUserId(client.getId())
                .status(ClientAccessStatus.PENDING)
                .requestNote(StringUtils.hasText(note) ? note.trim() : null)
                .build());

        orgMemberRepository.findByOrganizationId(org.getId()).stream()
                .filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN)
                .forEach(admin -> notificationService.notify(
                        org.getId(), admin.getUserId(), client.getId(),
                        NotificationType.CLIENT_ACCESS_REQUEST,
                        "Client connection request: " + client.getFullName(),
                        client.getEmail() + " requested a client connection with " + org.getName(),
                        "CLIENT_ACCESS", access.getId()));

        auditService.log(org.getId(), client.getId(), client.getEmail(),
                "CLIENT_CONNECTION_REQUESTED", "CLIENT_ACCESS", access.getId(),
                "Client requested connection to '" + org.getName() + "'", null);

        return ClientConnectionRow.builder()
                .id(access.getId())
                .organizationId(org.getId())
                .organizationName(org.getName())
                .organizationType(org.getOrganizationType())
                .country(org.getCountry())
                .status(access.getStatus().name())
                .requestNote(access.getRequestNote())
                .createdAt(access.getCreatedAt())
                .build();
    }

    // ---------------------------------------------------------
    // MONTHLY REPORTS (Project Progress Reports for Client Portal)
    // ---------------------------------------------------------
    @Transactional(readOnly = true)
    public List<MonthlyReportResponse> listMyMonthlyReports() {
        UUID userId = SecurityUtils.currentUserId();
        Set<UUID> projectIds = new HashSet<>();
        projectRepository.findAll().stream()
                .filter(p -> userId.equals(p.getClientUserId()))
                .forEach(p -> projectIds.add(p.getId()));
        projectMemberRepository.findByUserId(userId).forEach(pm -> projectIds.add(pm.getProjectId()));
        if (projectIds.isEmpty()) return List.of();

        List<MonthlyReport> reports = monthlyReportRepository
                .findByProjectIdInAndPublishedTrueOrderByReportMonthDesc(new ArrayList<>(projectIds));
        return mapReports(reports);
    }

    @Transactional(readOnly = true)
    public List<MonthlyReportResponse> listProjectMonthlyReports(UUID orgId, UUID projectId) {
        orgAccessService.requireMembership(orgId);
        Project project = projectRepository.findById(projectId)
                .filter(p -> p.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Project not found in organization"));
        return mapReports(monthlyReportRepository.findByProjectIdOrderByReportMonthDesc(project.getId()));
    }

    @Transactional
    public MonthlyReportResponse publishMonthlyReport(UUID orgId, UUID projectId, PublishMonthlyReportRequest req) {
        orgAccessService.requireManagerOrAdmin(orgId);
        Project project = projectRepository.findById(projectId)
                .filter(p -> p.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Project not found in organization"));

        long totalTasks = taskRepository.countByProjectId(projectId);
        long completedTasks = taskRepository.countByProjectIdAndStatusIn(
                projectId, List.of(TaskStatus.DONE, TaskStatus.COMPLETED));
        int pct = totalTasks == 0 ? project.getProgressPercent() : (int) Math.round((completedTasks * 100.0) / totalTasks);

        MonthlyReport report = monthlyReportRepository
                .findByProjectIdAndReportMonth(projectId, req.getReportMonth().trim())
                .orElseGet(() -> MonthlyReport.builder()
                        .organizationId(orgId)
                        .projectId(projectId)
                        .reportMonth(req.getReportMonth().trim())
                        .createdBy(SecurityUtils.currentUserId())
                        .build());

        report.setTitle(req.getTitle().trim());
        report.setSummary(req.getSummary().trim());
        report.setHighlights(StringUtils.hasText(req.getHighlights()) ? req.getHighlights().trim() : null);
        report.setNextSteps(StringUtils.hasText(req.getNextSteps()) ? req.getNextSteps().trim() : null);
        report.setTotalTasks((int) totalTasks);
        report.setCompletedTasks((int) completedTasks);
        report.setProgressPercent(pct);
        report.setPublished(true);
        report = monthlyReportRepository.save(report);

        if (project.getClientUserId() != null) {
            notificationService.notify(orgId, project.getClientUserId(), SecurityUtils.currentUserId(),
                    NotificationType.ANNOUNCEMENT,
                    "Monthly Report Published: " + report.getReportMonth(),
                    "A new progress report is available for " + project.getName(),
                    "MONTHLY_REPORT", report.getId());
        }

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "MONTHLY_REPORT_PUBLISHED", "MONTHLY_REPORT", report.getId(),
                "Published " + report.getReportMonth() + " report for " + project.getName(), null);

        return mapReports(List.of(report)).get(0);
    }

    private List<MonthlyReportResponse> mapReports(List<MonthlyReport> reports) {
        if (reports.isEmpty()) return List.of();
        Map<UUID, Project> projects = projectRepository.findAllById(
                        reports.stream().map(MonthlyReport::getProjectId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        Map<UUID, Organization> orgs = organizationRepository.findAllById(
                        reports.stream().map(MonthlyReport::getOrganizationId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Organization::getId, Function.identity()));

        return reports.stream().map(r -> {
            Project p = projects.get(r.getProjectId());
            Organization o = orgs.get(r.getOrganizationId());
            return MonthlyReportResponse.builder()
                    .id(r.getId())
                    .organizationId(r.getOrganizationId())
                    .organizationName(o != null ? o.getName() : "Organization")
                    .projectId(r.getProjectId())
                    .projectName(p != null ? p.getName() : "Project")
                    .reportMonth(r.getReportMonth())
                    .title(r.getTitle())
                    .summary(r.getSummary())
                    .completedTasks(r.getCompletedTasks())
                    .totalTasks(r.getTotalTasks())
                    .progressPercent(r.getProgressPercent())
                    .highlights(r.getHighlights())
                    .nextSteps(r.getNextSteps())
                    .createdAt(r.getCreatedAt())
                    .build();
        }).toList();
    }

    // --- DTOs ---

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ClientApprovalRow {
        private UUID id;
        private UUID userId;
        private String fullName;
        private String email;
        private String companyName;
        private String phoneNumber;
        private String country;
        private String approvalStatus;
        private String reviewNote;
        private long connectedOrgCount;
        private Instant approvedAt;
        private Instant createdAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ClientApprovalStatusResponse {
        private String approvalStatus;
        private String reviewNote;
        private Instant approvedAt;
        private long connectedOrgCount;
        private long pendingOrgCount;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ClientConnectionRow {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private String organizationType;
        private String country;
        private String status;
        private String requestNote;
        private Instant approvedAt;
        private Instant createdAt;
    }

    @Data
    public static class ClientConnectionRequest {
        private UUID organizationId;
        @Size(max = 1000)
        private String note;
    }

    @Data
    public static class ReviewNoteRequest {
        @Size(max = 1000)
        private String note;
    }

    @Data
    public static class PublishMonthlyReportRequest {
        @NotBlank(message = "Report month (YYYY-MM) is required")
        @Size(max = 7)
        private String reportMonth;
        @NotBlank(message = "Title is required")
        @Size(max = 200)
        private String title;
        @NotBlank(message = "Summary is required")
        private String summary;
        private String highlights;
        private String nextSteps;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class MonthlyReportResponse {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private UUID projectId;
        private String projectName;
        private String reportMonth;
        private String title;
        private String summary;
        private int completedTasks;
        private int totalTasks;
        private int progressPercent;
        private String highlights;
        private String nextSteps;
        private Instant createdAt;
    }
}
