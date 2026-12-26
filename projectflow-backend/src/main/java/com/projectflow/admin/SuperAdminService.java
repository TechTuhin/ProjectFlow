package com.projectflow.admin;

import com.projectflow.admin.AdminService.NameValueMetric;
import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.common.MaintenanceModeService;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.SecurityUtils;
import com.projectflow.storage.FileStorageService;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.*;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SuperAdminService {

    private static final DateTimeFormatter MONTH_FMT = DateTimeFormatter.ofPattern("MMM yyyy");
    private static final Set<String> EDITABLE_SETTING_KEYS = Set.of(
            "maintenance_mode",
            "allow_public_registration",
            "require_email_verification",
            "platform_support_email"
    );

    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository memberRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final EmployeeJoinRequestRepository joinRequestRepository;
    private final DepartmentRepository departmentRepository;
    private final TeamRepository teamRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final PlatformSettingRepository settingRepository;
    private final AppProperties appProperties;
    private final FileStorageService fileStorageService;
    private final MaintenanceModeService maintenanceModeService;

    public record UserPhotoPayload(Resource resource, String contentType) {}

    @Transactional(readOnly = true)
    public SuperAdminAnalyticsResponse getAnalytics() {
        List<Organization> orgs = organizationRepository.findAll();
        List<User> users = userRepository.findAll();
        List<Project> projects = projectRepository.findAll();

        long activeOrgs = orgs.stream().filter(Organization::isActive).count();
        long suspendedOrgs = orgs.stream().filter(o -> !o.isActive() || o.getVerificationStatus() == OrgVerificationStatus.SUSPENDED).count();
        long pendingOrgs = orgs.stream().filter(o -> o.getVerificationStatus() == OrgVerificationStatus.PENDING_VERIFICATION).count();

        YearMonth currentMonth = YearMonth.now(ZoneOffset.UTC);
        List<MonthlyGrowthPoint> monthly = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            YearMonth ym = currentMonth.minusMonths(i);
            Instant start = ym.atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
            Instant end = ym.plusMonths(1).atDay(1).atStartOfDay(ZoneOffset.UTC).toInstant();
            long orgCount = orgs.stream().filter(o -> o.getCreatedAt() != null && !o.getCreatedAt().isBefore(start) && o.getCreatedAt().isBefore(end)).count();
            long userCount = users.stream().filter(u -> u.getCreatedAt() != null && !u.getCreatedAt().isBefore(start) && u.getCreatedAt().isBefore(end)).count();
            long projectCount = projects.stream().filter(p -> p.getCreatedAt() != null && !p.getCreatedAt().isBefore(start) && p.getCreatedAt().isBefore(end)).count();
            monthly.add(new MonthlyGrowthPoint(ym.format(MONTH_FMT), orgCount, userCount, projectCount));
        }

        List<NameValueMetric> orgStatus = List.of(
                new NameValueMetric("ACTIVE", activeOrgs),
                new NameValueMetric("PENDING_VERIFICATION", pendingOrgs),
                new NameValueMetric("SUSPENDED", suspendedOrgs)
        );

        Map<String, Long> projStatusCounts = new LinkedHashMap<>();
        for (Project p : projects) {
            String key = p.getStatus() != null ? p.getStatus().name() : "PLANNING";
            projStatusCounts.merge(key, 1L, Long::sum);
        }
        List<NameValueMetric> projStatus = projStatusCounts.entrySet().stream()
                .map(e -> new NameValueMetric(e.getKey(), e.getValue()))
                .toList();

        return SuperAdminAnalyticsResponse.builder()
                .totalOrganizations(orgs.size())
                .activeOrganizations(activeOrgs)
                .suspendedOrganizations(suspendedOrgs)
                .pendingOrganizations(pendingOrgs)
                .totalUsers(users.size())
                .activeUsers(users.stream().filter(User::isActive).count())
                .totalProjects(projects.size())
                .activeProjects(projects.stream().filter(p -> !p.isArchived() && p.getStatus() != ProjectStatus.COMPLETED && p.getStatus() != ProjectStatus.CANCELLED).count())
                .completedProjects(projects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count())
                .monthlyGrowth(monthly)
                .orgStatusDistribution(orgStatus)
                .projectStatusDistribution(projStatus)
                .build();
    }

    @Transactional(readOnly = true)
    public FullOrgDetailResponse getFullOrganizationDetail(UUID orgId) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));

        List<OrganizationMember> members = memberRepository.findByOrganizationId(orgId);
        List<ClientOrganizationAccess> clientAccessList = clientAccessRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId);
        Set<UUID> userIds = new HashSet<>();
        members.forEach(m -> userIds.add(m.getUserId()));
        clientAccessList.forEach(c -> userIds.add(c.getClientUserId()));

        List<Project> orgProjects = projectRepository.findByOrganizationId(orgId);
        Map<UUID, UUID> pmByProject = new HashMap<>();
        for (Project p : orgProjects) {
            projectMemberRepository.findByProjectId(p.getId()).stream()
                    .filter(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER)
                    .findFirst()
                    .ifPresent(pm -> {
                        pmByProject.put(p.getId(), pm.getUserId());
                        userIds.add(pm.getUserId());
                    });
        }

        Map<UUID, User> users = userIds.isEmpty() ? Map.of() :
                userRepository.findAllById(userIds).stream()
                        .collect(Collectors.toMap(User::getId, Function.identity()));

        OrganizationMember ceoMember = members.stream()
                .filter(m -> m.getRole() == OrgRole.CEO)
                .findFirst().orElse(null);
        User ceoUser = ceoMember != null ? users.get(ceoMember.getUserId()) : null;

        long employeeCount = members.stream().filter(m -> m.getRole() == OrgRole.EMPLOYEE || m.getRole() == OrgRole.TEAM_MEMBER).count();
        long pmCount = members.stream().filter(m -> m.getRole() == OrgRole.PROJECT_MANAGER).count();
        long marketingCount = members.stream().filter(m -> m.getRole() == OrgRole.MARKETING_MANAGER).count();
        long orgAdminCount = members.stream().filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN).count();
        long ceoCount = members.stream().filter(m -> m.getRole() == OrgRole.CEO).count();

        List<FullOrgMember> memberRows = members.stream()
                .map(m -> {
                    User u = users.get(m.getUserId());
                    return FullOrgMember.builder()
                            .userId(m.getUserId())
                            .fullName(u != null ? u.getFullName() : "Unknown")
                            .username(u != null ? u.getUsername() : null)
                            .email(u != null ? u.getEmail() : "")
                            .phoneNumber(u != null ? u.getPhoneNumber() : null)
                            .address(u != null ? u.getAddress() : null)
                            .country(u != null ? u.getCountry() : null)
                            .bio(u != null ? u.getBio() : null)
                            .role(m.getRole() != null ? m.getRole().name() : "EMPLOYEE")
                            .jobTitle(u != null ? u.getJobTitle() : null)
                            .designation(u != null ? (StringUtils.hasText(u.getDesignation()) ? u.getDesignation() : u.getJobTitle()) : null)
                            .department(u != null ? u.getDepartment() : null)
                            .avatarUrl(u != null ? u.getAvatarUrl() : null)
                            .hasStoredPhoto(u != null && StringUtils.hasText(u.getAvatarStorageKey()))
                            .active(u != null && u.isActive())
                            .joinedAt(m.getJoinedAt())
                            .build();
                })
                .sorted(Comparator.comparing(FullOrgMember::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();

        List<FullOrgProject> projectRows = orgProjects.stream()
                .map(p -> {
                    UUID pmId = pmByProject.get(p.getId());
                    User pmUser = pmId != null ? users.get(pmId) : null;
                    return FullOrgProject.builder()
                            .id(p.getId())
                            .name(p.getName())
                            .code(p.getCode())
                            .status(p.getStatus() != null ? p.getStatus().name() : "PLANNING")
                            .priority(p.getPriority() != null ? p.getPriority().name() : "MEDIUM")
                            .progressPercent(p.getProgressPercent())
                            .projectManagerName(pmUser != null ? pmUser.getFullName() : null)
                            .taskCount(taskRepository.countByProjectId(p.getId()))
                            .deadline(p.getDeadline())
                            .createdAt(p.getCreatedAt())
                            .build();
                })
                .toList();

        List<FullOrgClient> clientRows = clientAccessList.stream()
                .map(c -> {
                    User u = users.get(c.getClientUserId());
                    return FullOrgClient.builder()
                            .accessId(c.getId())
                            .clientUserId(c.getClientUserId())
                            .fullName(u != null ? u.getFullName() : "Unknown")
                            .email(u != null ? u.getEmail() : "")
                            .companyName(u != null ? u.getCompanyName() : null)
                            .status(c.getStatus() != null ? c.getStatus().name() : "PENDING")
                            .approvedAt(c.getApprovedAt())
                            .createdAt(c.getCreatedAt())
                            .build();
                })
                .toList();

        List<AuditLogResponse> activity = auditService.findByOrganization(orgId, PageRequest.of(0, 25)).getContent();
        long totalTasks = taskRepository.countByOrganizationId(orgId);
        long completedTasks = taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.DONE)
                + taskRepository.countByOrganizationIdAndStatus(orgId, TaskStatus.COMPLETED);

        return FullOrgDetailResponse.builder()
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
                .ceoActive(ceoUser != null && ceoUser.isActive())
                .ceoJoinedAt(ceoMember != null ? ceoMember.getJoinedAt() : null)
                .memberCount(members.size())
                .employeesCount(employeeCount)
                .projectManagersCount(pmCount)
                .marketingManagersCount(marketingCount)
                .orgAdminsCount(orgAdminCount)
                .ceosCount(ceoCount)
                .projectCount(orgProjects.size())
                .activeProjectCount(orgProjects.stream().filter(p -> !p.isArchived()).count())
                .completedProjectCount(orgProjects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count())
                .totalTasks(totalTasks)
                .completedTasks(completedTasks)
                .departmentCount(departmentRepository.countByOrganizationIdAndArchivedFalse(orgId))
                .teamCount(teamRepository.countByOrganizationId(orgId))
                .pendingJoinRequests(joinRequestRepository.countByOrganizationIdAndStatus(orgId, JoinRequestStatus.PENDING))
                .pendingClientRequests(clientAccessRepository.countByOrganizationIdAndStatus(orgId, ClientAccessStatus.PENDING))
                .createdAt(org.getCreatedAt())
                .updatedAt(org.getUpdatedAt())
                .members(memberRows)
                .projects(projectRows)
                .clients(clientRows)
                .activityLogs(activity)
                .build();
    }

    @Transactional(readOnly = true)
    public List<OrgRequestRow> listOrganizationRequests() {
        return organizationRepository.findAll().stream()
                .filter(o -> o.getVerificationStatus() == OrgVerificationStatus.PENDING_VERIFICATION
                        || o.getVerificationStatus() == OrgVerificationStatus.SUSPENDED)
                .sorted(Comparator.comparing(Organization::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(o -> {
                    User applicant = o.getCreatedBy() != null ? userRepository.findById(o.getCreatedBy()).orElse(null) : null;
                    return OrgRequestRow.builder()
                            .id(o.getId())
                            .name(o.getName())
                            .organizationType(o.getOrganizationType())
                            .officialEmail(o.getOfficialEmail())
                            .country(o.getCountry())
                            .city(o.getCity())
                            .applicantName(applicant != null ? applicant.getFullName() : null)
                            .applicantEmail(applicant != null ? applicant.getEmail() : o.getOfficialEmail())
                            .verificationStatus(o.getVerificationStatus() != null ? o.getVerificationStatus().name() : "PENDING_VERIFICATION")
                            .active(o.isActive())
                            .createdAt(o.getCreatedAt())
                            .build();
                })
                .toList();
    }

    @Transactional
    public OrgRequestRow approveOrganizationRequest(UUID orgId, String note) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        org.setVerificationStatus(OrgVerificationStatus.ACTIVE);
        org.setActive(true);
        org = organizationRepository.save(org);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ADMIN_ORG_APPROVED", "ORGANIZATION", orgId,
                "Approved organization '" + org.getName() + "'" + (StringUtils.hasText(note) ? " — " + note.trim() : ""),
                null);

        User applicant = org.getCreatedBy() != null ? userRepository.findById(org.getCreatedBy()).orElse(null) : null;
        return OrgRequestRow.builder()
                .id(org.getId())
                .name(org.getName())
                .organizationType(org.getOrganizationType())
                .officialEmail(org.getOfficialEmail())
                .country(org.getCountry())
                .city(org.getCity())
                .applicantName(applicant != null ? applicant.getFullName() : null)
                .applicantEmail(applicant != null ? applicant.getEmail() : org.getOfficialEmail())
                .verificationStatus(org.getVerificationStatus().name())
                .active(org.isActive())
                .createdAt(org.getCreatedAt())
                .build();
    }

    @Transactional
    public OrgRequestRow rejectOrganizationRequest(UUID orgId, String note) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        org.setVerificationStatus(OrgVerificationStatus.SUSPENDED);
        org.setActive(false);
        org = organizationRepository.save(org);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ADMIN_ORG_REJECTED", "ORGANIZATION", orgId,
                "Rejected/suspended organization '" + org.getName() + "'" + (StringUtils.hasText(note) ? " — " + note.trim() : ""),
                null);

        User applicant = org.getCreatedBy() != null ? userRepository.findById(org.getCreatedBy()).orElse(null) : null;
        return OrgRequestRow.builder()
                .id(org.getId())
                .name(org.getName())
                .organizationType(org.getOrganizationType())
                .officialEmail(org.getOfficialEmail())
                .country(org.getCountry())
                .city(org.getCity())
                .applicantName(applicant != null ? applicant.getFullName() : null)
                .applicantEmail(applicant != null ? applicant.getEmail() : org.getOfficialEmail())
                .verificationStatus(org.getVerificationStatus().name())
                .active(org.isActive())
                .createdAt(org.getCreatedAt())
                .build();
    }

    @Transactional(readOnly = true)
    public SafeUserDetailResponse getUserDetail(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        List<OrganizationMember> memberships = memberRepository.findByUserId(userId);
        Map<UUID, Organization> orgMap = memberships.isEmpty() ? Map.of() :
                organizationRepository.findAllById(memberships.stream().map(OrganizationMember::getOrganizationId).toList())
                        .stream().collect(Collectors.toMap(Organization::getId, Function.identity()));

        List<UserOrgMembership> orgRows = memberships.stream()
                .map(m -> {
                    Organization o = orgMap.get(m.getOrganizationId());
                    return new UserOrgMembership(m.getOrganizationId(), o != null ? o.getName() : "Organization",
                            m.getRole() != null ? m.getRole().name() : "EMPLOYEE", m.getJoinedAt());
                })
                .toList();

        return SafeUserDetailResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .username(user.getUsername())
                .email(user.getEmail())
                .role(user.getRole() != null ? user.getRole().name() : "EMPLOYEE")
                .jobTitle(user.getJobTitle())
                .designation(StringUtils.hasText(user.getDesignation()) ? user.getDesignation() : user.getJobTitle())
                .department(user.getDepartment())
                .companyName(user.getCompanyName())
                .phoneNumber(user.getPhoneNumber())
                .country(user.getCountry())
                .address(user.getAddress())
                .bio(user.getBio())
                .avatarUrl(user.getAvatarUrl())
                .hasStoredPhoto(StringUtils.hasText(user.getAvatarStorageKey()))
                .authProvider(user.getAuthProvider() != null ? user.getAuthProvider().name() : "LOCAL")
                .active(user.isActive())
                .emailVerified(user.isEmailVerified())
                .lastLoginAt(user.getLastLoginAt())
                .createdAt(user.getCreatedAt())
                .memberships(orgRows)
                .build();
    }

    @Transactional
    public void deleteUser(UUID userId) {
        UUID actorId = SecurityUtils.currentUserId();
        if (actorId.equals(userId)) {
            throw ApiException.badRequest("You cannot delete your own Super Admin account.");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        if (user.getRole() == Role.SUPER_ADMIN) {
            throw ApiException.forbidden("Super Admin accounts cannot be deleted from this console.");
        }

        String deletedEmail = user.getEmail();
        String deletedName = user.getFullName();
        String deletedRole = user.getRole() != null ? user.getRole().name() : "USER";
        String photoKey = user.getAvatarStorageKey();

        userRepository.delete(user);
        userRepository.flush();

        if (StringUtils.hasText(photoKey)) {
            try {
                fileStorageService.delete(photoKey);
            } catch (Exception ignored) {
                // Non-fatal storage cleanup
            }
        }

        auditService.log(null, actorId, SecurityUtils.currentUser().getEmail(),
                "ADMIN_USER_DELETED", "USER", userId,
                "Deleted registered user '" + deletedName + "' (" + deletedEmail + ", role=" + deletedRole + ")",
                null);
    }

    @Transactional(readOnly = true)
    public UserPhotoPayload getUserPhoto(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        if (!StringUtils.hasText(user.getAvatarStorageKey())) {
            throw ApiException.notFound("User has no uploaded profile photo");
        }
        Resource resource = fileStorageService.load(user.getAvatarStorageKey());
        String lower = user.getAvatarStorageKey().toLowerCase(Locale.ROOT);
        String contentType = "image/jpeg";
        if (lower.endsWith(".png")) contentType = "image/png";
        else if (lower.endsWith(".webp")) contentType = "image/webp";
        else if (lower.endsWith(".gif")) contentType = "image/gif";
        else if (lower.endsWith(".bmp")) contentType = "image/bmp";
        else if (lower.endsWith(".avif")) contentType = "image/avif";
        else if (lower.endsWith(".heic")) contentType = "image/heic";
        else if (lower.endsWith(".heif")) contentType = "image/heif";
        return new UserPhotoPayload(resource, contentType);
    }

    @Transactional(readOnly = true)
    public List<PlatformProjectRow> listAllProjects(String search, ProjectStatus status) {
        String needle = StringUtils.hasText(search) ? search.trim().toLowerCase() : null;
        List<Project> projects = projectRepository.findAll();

        Set<UUID> orgIds = new HashSet<>();
        Set<UUID> userIds = new HashSet<>();
        Map<UUID, UUID> pmByProject = new HashMap<>();
        for (Project p : projects) {
            orgIds.add(p.getOrganizationId());
            if (p.getPartnerOrganizationId() != null) orgIds.add(p.getPartnerOrganizationId());
            if (p.getClientUserId() != null) userIds.add(p.getClientUserId());
            projectMemberRepository.findByProjectId(p.getId()).stream()
                    .filter(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER)
                    .findFirst()
                    .ifPresent(pm -> {
                        pmByProject.put(p.getId(), pm.getUserId());
                        userIds.add(pm.getUserId());
                    });
        }
        Map<UUID, Organization> orgMap = orgIds.isEmpty() ? Map.of() :
                organizationRepository.findAllById(orgIds).stream().collect(Collectors.toMap(Organization::getId, Function.identity()));
        Map<UUID, User> userMap = userIds.isEmpty() ? Map.of() :
                userRepository.findAllById(userIds).stream().collect(Collectors.toMap(User::getId, Function.identity()));

        return projects.stream()
                .filter(p -> status == null || p.getStatus() == status)
                .filter(p -> {
                    if (needle == null) return true;
                    Organization org = orgMap.get(p.getOrganizationId());
                    return p.getName().toLowerCase().contains(needle)
                            || (p.getCode() != null && p.getCode().toLowerCase().contains(needle))
                            || (org != null && org.getName().toLowerCase().contains(needle));
                })
                .sorted(Comparator.comparing(Project::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(p -> {
                    Organization owner = orgMap.get(p.getOrganizationId());
                    Organization partner = p.getPartnerOrganizationId() != null ? orgMap.get(p.getPartnerOrganizationId()) : null;
                    User client = p.getClientUserId() != null ? userMap.get(p.getClientUserId()) : null;
                    User pm = pmByProject.get(p.getId()) != null ? userMap.get(pmByProject.get(p.getId())) : null;
                    return PlatformProjectRow.builder()
                            .id(p.getId())
                            .name(p.getName())
                            .code(p.getCode())
                            .organizationId(p.getOrganizationId())
                            .organizationName(owner != null ? owner.getName() : "Organization")
                            .partnerOrClient(partner != null ? partner.getName() : (client != null ? client.getFullName() : "Internal"))
                            .projectManagerName(pm != null ? pm.getFullName() : null)
                            .status(p.getStatus() != null ? p.getStatus().name() : "PLANNING")
                            .priority(p.getPriority() != null ? p.getPriority().name() : "MEDIUM")
                            .progressPercent(p.getProgressPercent())
                            .deadline(p.getDeadline())
                            .createdAt(p.getCreatedAt())
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public PlatformSettingsResponse getPlatformSettings() {
        List<PlatformSetting> rows = settingRepository.findAll();
        Map<String, String> values = new LinkedHashMap<>();
        rows.forEach(r -> values.put(r.getSettingKey(), r.getSettingValue()));

        return PlatformSettingsResponse.builder()
                .maintenanceMode(Boolean.parseBoolean(values.getOrDefault("maintenance_mode", "false")))
                .allowPublicRegistration(Boolean.parseBoolean(values.getOrDefault("allow_public_registration", "true")))
                .requireEmailVerification(Boolean.parseBoolean(values.getOrDefault("require_email_verification", "true")))
                .platformSupportEmail(values.getOrDefault("platform_support_email", "support@projectflow.local"))
                .emailProvider(appProperties.getEmail().getProvider())
                .emailConfigured(isEmailConfigured())
                .emailFromAddress(safeMaskEmail(appProperties.getEmail().getFrom()))
                .googleOAuthEnabled(StringUtils.hasText(appProperties.getGoogle().getClientId()))
                .storageProvider(appProperties.getStorage().getProvider())
                .aiConfigured(StringUtils.hasText(appProperties.getAi().getApiKey()))
                .rateLimitEnabled(appProperties.getRateLimit().isEnabled())
                .build();
    }

    @Transactional
    public PlatformSettingsResponse updatePlatformSettings(UpdatePlatformSettingsRequest req) {
        UUID actorId = SecurityUtils.currentUserId();
        upsertSetting("maintenance_mode", String.valueOf(req.isMaintenanceMode()), "Maintenance mode toggle", actorId);
        upsertSetting("allow_public_registration", String.valueOf(req.isAllowPublicRegistration()), "Allow public registrations", actorId);
        upsertSetting("require_email_verification", String.valueOf(req.isRequireEmailVerification()), "Require email verification", actorId);
        if (StringUtils.hasText(req.getPlatformSupportEmail())) {
            upsertSetting("platform_support_email", req.getPlatformSupportEmail().trim(), "Platform support email", actorId);
        }

        auditService.log(null, actorId, SecurityUtils.currentUser().getEmail(),
                "ADMIN_SETTINGS_UPDATED", "PLATFORM_SETTING", null,
                "Updated platform settings (maintenanceMode=" + req.isMaintenanceMode()
                        + ", allowPublicRegistration=" + req.isAllowPublicRegistration()
                        + ", requireEmailVerification=" + req.isRequireEmailVerification() + ")",
                null);

        maintenanceModeService.invalidateCache();
        return getPlatformSettings();
    }

    private void upsertSetting(String key, String value, String description, UUID actorId) {
        if (!EDITABLE_SETTING_KEYS.contains(key)) return;
        PlatformSetting setting = settingRepository.findBySettingKey(key)
                .orElseGet(() -> PlatformSetting.builder().settingKey(key).description(description).build());
        setting.setSettingValue(value);
        setting.setUpdatedBy(actorId);
        settingRepository.save(setting);
    }

    private boolean isEmailConfigured() {
        String provider = appProperties.getEmail().getProvider();
        if ("brevo".equalsIgnoreCase(provider)) {
            return StringUtils.hasText(appProperties.getEmail().getBrevo().getApiKey());
        }
        return !"log".equalsIgnoreCase(provider);
    }

    private String safeMaskEmail(String email) {
        if (!StringUtils.hasText(email)) return "";
        return email.trim();
    }

    // --- DTOs ---

    @Data @AllArgsConstructor
    public static class MonthlyGrowthPoint {
        private String month;
        private long organizations;
        private long users;
        private long projects;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class SuperAdminAnalyticsResponse {
        private long totalOrganizations;
        private long activeOrganizations;
        private long suspendedOrganizations;
        private long pendingOrganizations;
        private long totalUsers;
        private long activeUsers;
        private long totalProjects;
        private long activeProjects;
        private long completedProjects;
        private List<MonthlyGrowthPoint> monthlyGrowth;
        private List<NameValueMetric> orgStatusDistribution;
        private List<NameValueMetric> projectStatusDistribution;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class FullOrgDetailResponse {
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
        private boolean ceoActive;
        private Instant ceoJoinedAt;
        private long memberCount;
        private long employeesCount;
        private long projectManagersCount;
        private long marketingManagersCount;
        private long orgAdminsCount;
        private long ceosCount;
        private long projectCount;
        private long activeProjectCount;
        private long completedProjectCount;
        private long totalTasks;
        private long completedTasks;
        private long departmentCount;
        private long teamCount;
        private long pendingJoinRequests;
        private long pendingClientRequests;
        private Instant createdAt;
        private Instant updatedAt;
        private List<FullOrgMember> members;
        private List<FullOrgProject> projects;
        private List<FullOrgClient> clients;
        private List<AuditLogResponse> activityLogs;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class FullOrgMember {
        private UUID userId;
        private String fullName;
        private String username;
        private String email;
        private String phoneNumber;
        private String address;
        private String country;
        private String bio;
        private String role;
        private String jobTitle;
        private String designation;
        private String department;
        private String avatarUrl;
        private boolean hasStoredPhoto;
        private boolean active;
        private Instant joinedAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class FullOrgProject {
        private UUID id;
        private String name;
        private String code;
        private String status;
        private String priority;
        private int progressPercent;
        private String projectManagerName;
        private long taskCount;
        private LocalDate deadline;
        private Instant createdAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class FullOrgClient {
        private UUID accessId;
        private UUID clientUserId;
        private String fullName;
        private String email;
        private String companyName;
        private String status;
        private Instant approvedAt;
        private Instant createdAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class OrgRequestRow {
        private UUID id;
        private String name;
        private String organizationType;
        private String officialEmail;
        private String country;
        private String city;
        private String applicantName;
        private String applicantEmail;
        private String verificationStatus;
        private boolean active;
        private Instant createdAt;
    }

    @Data @AllArgsConstructor
    public static class UserOrgMembership {
        private UUID organizationId;
        private String organizationName;
        private String role;
        private Instant joinedAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class SafeUserDetailResponse {
        private UUID id;
        private String fullName;
        private String username;
        private String email;
        private String role;
        private String jobTitle;
        private String designation;
        private String department;
        private String companyName;
        private String phoneNumber;
        private String country;
        private String address;
        private String bio;
        private String avatarUrl;
        private boolean hasStoredPhoto;
        private String authProvider;
        private boolean active;
        private boolean emailVerified;
        private Instant lastLoginAt;
        private Instant createdAt;
        private List<UserOrgMembership> memberships;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class PlatformProjectRow {
        private UUID id;
        private String name;
        private String code;
        private UUID organizationId;
        private String organizationName;
        private String partnerOrClient;
        private String projectManagerName;
        private String status;
        private String priority;
        private int progressPercent;
        private LocalDate deadline;
        private Instant createdAt;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class PlatformSettingsResponse {
        private boolean maintenanceMode;
        private boolean allowPublicRegistration;
        private boolean requireEmailVerification;
        private String platformSupportEmail;
        private String emailProvider;
        private boolean emailConfigured;
        private String emailFromAddress;
        private boolean googleOAuthEnabled;
        private String storageProvider;
        private boolean aiConfigured;
        private boolean rateLimitEnabled;
    }

    @Data
    public static class UpdatePlatformSettingsRequest {
        private boolean maintenanceMode;
        private boolean allowPublicRegistration = true;
        private boolean requireEmailVerification = true;
        private String platformSupportEmail;
    }

    @Data
    public static class OrgRequestDecision {
        private String note;
    }
}
