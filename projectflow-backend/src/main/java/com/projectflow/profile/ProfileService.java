package com.projectflow.profile;

import com.projectflow.audit.AuditLog;
import com.projectflow.audit.AuditLogRepository;
import com.projectflow.audit.AuditService;
import com.projectflow.auth.AuthService;
import com.projectflow.auth.PasswordPolicyValidator;
import com.projectflow.auth.RefreshToken;
import com.projectflow.auth.RefreshTokenRepository;
import com.projectflow.client.ClientProfile;
import com.projectflow.client.ClientProfileRepository;
import com.projectflow.client.MonthlyReportRepository;
import com.projectflow.common.Enums.*;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.exception.ApiException;
import com.projectflow.organization.*;
import com.projectflow.profile.ProfileDtos.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.SecurityUtils;
import com.projectflow.storage.FileStorageService;
import com.projectflow.task.Task;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProfileService {

    private static final long MAX_PHOTO_BYTES = 10L * 1024L * 1024L; // 10 MB
    private static final Set<String> ALLOWED_PHOTO_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/pjpeg", "image/jfif",
            "image/png", "image/x-png", "image/webp", "image/gif",
            "image/bmp", "image/x-ms-bmp", "image/avif", "image/heic", "image/heif"
    );
    private static final Set<String> ALLOWED_PHOTO_EXTENSIONS = Set.of(
            ".jpg", ".jpeg", ".jfif", ".png", ".webp", ".gif", ".bmp", ".avif", ".heic", ".heif"
    );
    private static final Set<Role> ELIGIBLE_ROLES = Set.of(
            Role.CEO, Role.PROJECT_MANAGER, Role.EMPLOYEE, Role.CLIENT
    );
    private static final Set<String> LOGIN_HISTORY_ACTIONS = Set.of(
            "USER_LOGIN", "USER_LOGIN_GOOGLE", "USER_LOGOUT",
            "PASSWORD_CHANGED", "PASSWORD_RESET_COMPLETED",
            "SESSION_REVOKED", "OTHER_SESSIONS_REVOKED",
            "EMAIL_VERIFIED", "PROFILE_UPDATED", "PROFILE_PHOTO_UPDATED"
    );

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository orgMemberRepository;
    private final EmployeeJoinRequestRepository joinRequestRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final ClientProfileRepository clientProfileRepository;
    private final MonthlyReportRepository monthlyReportRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TaskRepository taskRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditService auditService;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;
    private final FileStorageService fileStorageService;

    public record DownloadedPhoto(Resource resource, String contentType) {}

    @Transactional(readOnly = true)
    public ProfileResponse getProfile(UUID requestedOrgId) {
        User user = requireEligibleUser();
        Role effectiveRole = resolveEffectiveRole(user, requestedOrgId);
        OrganizationMember primaryMembership = effectiveRole == Role.CLIENT
                ? null
                : resolvePrimaryMembership(user.getId(), requestedOrgId, effectiveRole);

        ProfileOrganizationDetails orgDetails = null;
        if (effectiveRole != Role.CLIENT && primaryMembership != null) {
            Organization org = organizationRepository.findById(primaryMembership.getOrganizationId()).orElse(null);
            if (org != null) {
                orgDetails = ProfileOrganizationDetails.builder()
                        .id(org.getId())
                        .name(org.getName())
                        .organizationType(org.getOrganizationType())
                        .verificationStatus(org.getVerificationStatus())
                        .officialEmail(org.getOfficialEmail())
                        .phoneNumber(org.getPhoneNumber())
                        .website(org.getWebsite())
                        .city(org.getCity())
                        .state(org.getState())
                        .country(org.getCountry())
                        .businessAddress(org.getBusinessAddress())
                        .myRole(primaryMembership.getRole().name())
                        .memberCount(orgMemberRepository.countByOrganizationId(org.getId()))
                        .projectCount(projectRepository.countByOrganizationIdAndArchivedFalse(org.getId()))
                        .build();
            }
        }

        List<ConnectedOrgItem> connectedOrgs = null;
        Map<String, Object> roleSummary = buildRoleSummary(user, effectiveRole, primaryMembership);
        if (effectiveRole == Role.CLIENT) {
            connectedOrgs = loadConnectedOrganizations(user.getId());
        }

        String displayDesignation = StringUtils.hasText(user.getDesignation())
                ? user.getDesignation()
                : user.getJobTitle();

        return ProfileResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .username(user.getUsername())
                .email(user.getEmail())
                .phoneNumber(user.getPhoneNumber())
                .designation(displayDesignation)
                .department(user.getDepartment())
                .companyName(user.getCompanyName())
                .country(user.getCountry())
                .address(user.getAddress())
                .bio(user.getBio())
                .avatarUrl(user.getAvatarUrl())
                .hasStoredPhoto(StringUtils.hasText(user.getAvatarStorageKey()))
                .avatarStorageProvider(user.getAvatarStorageProvider())
                .storageProvider(fileStorageService.getProvider().name())
                .themePreference(user.getThemePreference())
                .role(effectiveRole)
                .authProvider(user.getAuthProvider())
                .active(user.isActive())
                .emailVerified(user.isEmailVerified())
                .lastLoginAt(user.getLastLoginAt())
                .createdAt(user.getCreatedAt())
                .organizationDetails(orgDetails)
                .roleSummary(roleSummary)
                .connectedOrganizations(connectedOrgs)
                .build();
    }

    @Transactional
    public ProfileResponse updateProfile(UpdateAccountProfileRequest request, UUID requestedOrgId, String ipAddress) {
        User user = requireEligibleUser();
        Role effectiveRole = resolveEffectiveRole(user, requestedOrgId);

        user.setFullName(request.getFullName().trim());

        String username = trimToNull(request.getUsername());
        if (username != null) {
            username = username.toLowerCase(Locale.ROOT);
            if (userRepository.existsByUsernameIgnoreCaseAndIdNot(username, user.getId())) {
                throw ApiException.conflict("That username is already taken. Please choose another.");
            }
        }
        user.setUsername(username);
        user.setPhoneNumber(trimToNull(request.getPhoneNumber()));

        String designation = trimToNull(request.getDesignation());
        user.setDesignation(designation);
        user.setJobTitle(designation);

        user.setCountry(trimToNull(request.getCountry()));
        user.setAddress(trimToNull(request.getAddress()));
        user.setBio(trimToNull(request.getBio()));

        if (effectiveRole == Role.CLIENT) {
            user.setCompanyName(trimToNull(request.getCompanyName()));
        } else {
            user.setDepartment(trimToNull(request.getDepartment()));
        }

        if (StringUtils.hasText(request.getThemePreference())) {
            user.setThemePreference(request.getThemePreference());
        }

        userRepository.save(user);

        if (effectiveRole == Role.CLIENT) {
            clientProfileRepository.findByUserId(user.getId()).ifPresent(cp -> {
                cp.setCompanyName(user.getCompanyName());
                cp.setPhoneNumber(user.getPhoneNumber());
                cp.setCountry(user.getCountry());
                cp.setBio(user.getBio());
                clientProfileRepository.save(cp);
            });
        }

        auditService.log(null, user.getId(), user.getEmail(),
                "PROFILE_UPDATED", "USER", user.getId(),
                "Updated profile & account settings", ipAddress);

        return getProfile(requestedOrgId);
    }

    @Transactional
    public PhotoUploadResponse uploadPhoto(MultipartFile file, String ipAddress) {
        User user = requireEligibleUser();
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("Please select an image file to upload");
        }
        if (file.getSize() > MAX_PHOTO_BYTES) {
            throw ApiException.badRequest("Profile photo must be 10 MB or smaller");
        }
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ROOT).trim() : "";
        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase(Locale.ROOT).trim() : "";
        boolean isSvg = "image/svg+xml".equals(contentType) || originalName.endsWith(".svg") || originalName.endsWith(".svgz");
        if (isSvg) {
            throw ApiException.badRequest("SVG images are not allowed for security reasons. Please upload JPG, PNG, WebP, GIF, BMP, AVIF, or HEIC.");
        }
        boolean validType = ALLOWED_PHOTO_TYPES.contains(contentType);
        boolean validExt = ALLOWED_PHOTO_EXTENSIONS.stream().anyMatch(originalName::endsWith);
        if (!validType && !validExt) {
            throw ApiException.badRequest("Unsupported image format. Please upload JPG, JPEG, PNG, WebP, GIF, BMP, AVIF, or HEIC.");
        }

        String oldKey = user.getAvatarStorageKey();
        String storageKey = fileStorageService.store(file, "avatars/" + user.getId());
        String provider = fileStorageService.getProvider().name();

        user.setAvatarStorageKey(storageKey);
        user.setAvatarStorageProvider(provider);
        user.setAvatarUrl("/profile/photo?v=" + Instant.now().toEpochMilli());
        userRepository.save(user);

        if (StringUtils.hasText(oldKey) && !oldKey.equals(storageKey)) {
            try {
                fileStorageService.delete(oldKey);
            } catch (Exception ex) {
                log.warn("Could not delete old avatar {}: {}", oldKey, ex.getMessage());
            }
        }

        auditService.log(null, user.getId(), user.getEmail(),
                "PROFILE_PHOTO_UPDATED", "USER", user.getId(),
                "Uploaded profile photo via " + provider, ipAddress);

        return PhotoUploadResponse.builder()
                .avatarUrl(user.getAvatarUrl())
                .storageProvider(provider)
                .hasStoredPhoto(true)
                .build();
    }

    @Transactional(readOnly = true)
    public DownloadedPhoto getOwnPhoto() {
        User user = requireEligibleUser();
        if (!StringUtils.hasText(user.getAvatarStorageKey())) {
            throw ApiException.notFound("No uploaded profile photo found");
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
        return new DownloadedPhoto(resource, contentType);
    }

    @Transactional
    public void deletePhoto(String ipAddress) {
        User user = requireEligibleUser();
        String oldKey = user.getAvatarStorageKey();
        if (StringUtils.hasText(oldKey)) {
            try {
                fileStorageService.delete(oldKey);
            } catch (Exception ex) {
                log.warn("Could not delete avatar {}: {}", oldKey, ex.getMessage());
            }
        }
        user.setAvatarStorageKey(null);
        user.setAvatarStorageProvider(null);
        user.setAvatarUrl(null);
        userRepository.save(user);

        auditService.log(null, user.getId(), user.getEmail(),
                "PROFILE_PHOTO_UPDATED", "USER", user.getId(),
                "Removed profile photo", ipAddress);
    }

    @Transactional
    public void changePassword(ProfileChangePasswordRequest request, String cookieRefreshToken, String ipAddress) {
        User user = requireEligibleUser();
        if (user.getAuthProvider() == AuthProvider.GOOGLE && !StringUtils.hasText(user.getPasswordHash())) {
            throw ApiException.badRequest("Password changes are not available for Google-only accounts");
        }
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.getNewPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("New password must be different from your current password");
        }
        PasswordPolicyValidator.validate(request.getNewPassword(), null);
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        if (request.isRevokeOtherSessions()) {
            String effectiveToken = StringUtils.hasText(request.getCurrentRefreshToken())
                    ? request.getCurrentRefreshToken() : cookieRefreshToken;
            UUID currentFamily = resolveCurrentFamilyId(user.getId(), effectiveToken);
            if (currentFamily != null) {
                refreshTokenRepository.revokeOtherFamiliesForUser(user.getId(), currentFamily, Instant.now());
            }
        }

        auditService.log(null, user.getId(), user.getEmail(),
                "PASSWORD_CHANGED", "USER", user.getId(),
                request.isRevokeOtherSessions()
                        ? "Password changed and other sessions signed out"
                        : "Password changed",
                ipAddress);
    }

    @Transactional
    public void resendVerificationEmail() {
        User user = requireEligibleUser();
        if (user.isEmailVerified()) {
            throw ApiException.badRequest("Your email address is already verified");
        }
        authService.resendVerification(user.getEmail());
    }

    @Transactional(readOnly = true)
    public List<ActiveSessionResponse> listActiveSessions(String rawRefreshToken) {
        User user = requireEligibleUser();
        UUID currentFamily = resolveCurrentFamilyId(user.getId(), rawRefreshToken);
        List<RefreshToken> activeTokens = refreshTokenRepository
                .findByUserIdAndRevokedFalseAndExpiresAtAfterOrderByCreatedAtDesc(user.getId(), Instant.now());

        Map<UUID, RefreshToken> latestByFamily = new LinkedHashMap<>();
        for (RefreshToken rt : activeTokens) {
            latestByFamily.putIfAbsent(rt.getFamilyId(), rt);
        }

        return latestByFamily.values().stream()
                .map(rt -> ActiveSessionResponse.builder()
                        .sessionId(rt.getFamilyId())
                        .deviceLabel(parseDeviceLabel(rt.getUserAgent()))
                        .userAgent(rt.getUserAgent())
                        .ipAddress(rt.getIpAddress())
                        .createdAt(rt.getCreatedAt())
                        .expiresAt(rt.getExpiresAt())
                        .current(currentFamily != null && currentFamily.equals(rt.getFamilyId()))
                        .build())
                .toList();
    }

    @Transactional
    public void revokeSession(UUID familyId, String ipAddress) {
        User user = requireEligibleUser();
        List<RefreshToken> familyTokens = refreshTokenRepository.findByUserIdAndFamilyIdOrderByCreatedAtDesc(user.getId(), familyId);
        if (familyTokens.isEmpty()) {
            throw ApiException.notFound("Active session not found");
        }
        refreshTokenRepository.revokeFamily(familyId, Instant.now());
        auditService.log(null, user.getId(), user.getEmail(),
                "SESSION_REVOKED", "USER", user.getId(),
                "Revoked session " + familyId, ipAddress);
    }

    @Transactional
    public int revokeOtherSessions(String rawRefreshToken, String ipAddress) {
        User user = requireEligibleUser();
        UUID currentFamily = resolveCurrentFamilyId(user.getId(), rawRefreshToken);
        if (currentFamily == null) {
            throw ApiException.badRequest("Could not identify current session. Please refresh or sign in again.");
        }
        int count = refreshTokenRepository.revokeOtherFamiliesForUser(user.getId(), currentFamily, Instant.now());
        auditService.log(null, user.getId(), user.getEmail(),
                "OTHER_SESSIONS_REVOKED", "USER", user.getId(),
                "Signed out " + count + " other active session token(s)", ipAddress);
        return count;
    }

    @Transactional(readOnly = true)
    public List<LoginHistoryItem> getLoginHistory() {
        User user = requireEligibleUser();
        List<AuditLog> entries = auditLogRepository.findTop30ByUserIdOrderByCreatedAtDesc(user.getId());
        return entries.stream()
                .filter(e -> LOGIN_HISTORY_ACTIONS.contains(e.getAction()))
                .map(e -> LoginHistoryItem.builder()
                        .id(e.getId())
                        .action(e.getAction())
                        .status(e.getAction().contains("LOGOUT") || e.getAction().contains("REVOKED") ? "REVOKED" : "SUCCESS")
                        .details(e.getDetails())
                        .ipAddress(e.getIpAddress())
                        .timestamp(e.getCreatedAt())
                        .build())
                .toList();
    }

    // ---------------------------------------------------------
    // Role Gate & Role-Specific Summaries
    // ---------------------------------------------------------
    private User requireEligibleUser() {
        UUID userId = SecurityUtils.currentUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.unauthorized("User not found"));
        if (user.getRole() == Role.SUPER_ADMIN || user.getRole() == Role.ORGANIZATION_ADMIN) {
            throw ApiException.forbidden(
                    "Profile & Account Settings is available only for CEO, Project Manager, Employee, and Client accounts.");
        }
        Role effective = resolveEffectiveRole(user, null);
        if (!ELIGIBLE_ROLES.contains(effective)) {
            throw ApiException.forbidden(
                    "Profile & Account Settings is available only for CEO, Project Manager, Employee, and Client accounts.");
        }
        return user;
    }

    private Role resolveEffectiveRole(User user, UUID requestedOrgId) {
        if (user.getRole() == Role.SUPER_ADMIN || user.getRole() == Role.ORGANIZATION_ADMIN) {
            return user.getRole();
        }
        if (user.getRole() == Role.CLIENT) {
            return Role.CLIENT;
        }
        List<OrganizationMember> memberships = orgMemberRepository.findByUserId(user.getId());
        if (requestedOrgId != null) {
            Optional<OrganizationMember> scoped = memberships.stream()
                    .filter(m -> requestedOrgId.equals(m.getOrganizationId()))
                    .findFirst();
            if (scoped.isPresent()) {
                Role mapped = mapOrgRole(scoped.get().getRole());
                if (mapped == Role.ORGANIZATION_ADMIN) {
                    throw ApiException.forbidden(
                            "Profile & Account Settings is excluded for Organization Admin accounts.");
                }
                if (ELIGIBLE_ROLES.contains(mapped)) return mapped;
            }
        }
        if (ELIGIBLE_ROLES.contains(user.getRole())) {
            return user.getRole();
        }
        for (OrganizationMember m : memberships) {
            Role mapped = mapOrgRole(m.getRole());
            if (ELIGIBLE_ROLES.contains(mapped)) {
                return mapped;
            }
        }
        return user.getRole();
    }

    private Role mapOrgRole(OrgRole role) {
        return switch (role) {
            case ORGANIZATION_ADMIN -> Role.ORGANIZATION_ADMIN;
            case CEO -> Role.CEO;
            case PROJECT_MANAGER -> Role.PROJECT_MANAGER;
            case EMPLOYEE -> Role.EMPLOYEE;
            case MARKETING_MANAGER -> Role.MARKETING_MANAGER;
            case TEAM_MEMBER -> Role.TEAM_MEMBER;
        };
    }

    private OrganizationMember resolvePrimaryMembership(UUID userId, UUID requestedOrgId, Role effectiveRole) {
        List<OrganizationMember> memberships = orgMemberRepository.findByUserId(userId);
        if (memberships.isEmpty()) return null;
        if (requestedOrgId != null) {
            Optional<OrganizationMember> match = memberships.stream()
                    .filter(m -> requestedOrgId.equals(m.getOrganizationId()))
                    .findFirst();
            if (match.isPresent()) return match.get();
        }
        return memberships.stream()
                .filter(m -> mapOrgRole(m.getRole()) == effectiveRole)
                .findFirst()
                .orElse(memberships.get(0));
    }

    private Map<String, Object> buildRoleSummary(User user, Role effectiveRole, OrganizationMember primaryMembership) {
        Map<String, Object> summary = new LinkedHashMap<>();
        UUID userId = user.getId();

        if (effectiveRole == Role.CEO) {
            summary.put("roleLabel", "Chief Executive Officer (CEO)");
            summary.put("ceoLimit", "1 per organization");
            if (primaryMembership != null) {
                UUID orgId = primaryMembership.getOrganizationId();
                List<Project> orgProjects = projectRepository.findByOrganizationId(orgId).stream()
                        .filter(p -> !p.isArchived()).toList();
                long active = orgProjects.stream()
                        .filter(p -> p.getStatus() == ProjectStatus.IN_PROGRESS || p.getStatus() == ProjectStatus.PLANNING)
                        .count();
                summary.put("memberCount", orgMemberRepository.countByOrganizationId(orgId));
                summary.put("projectCount", orgProjects.size());
                summary.put("activeProjectsCount", active);
                summary.put("pendingJoinRequestsCount",
                        joinRequestRepository.countByOrganizationIdAndStatus(orgId, JoinRequestStatus.PENDING));
            }
        } else if (effectiveRole == Role.PROJECT_MANAGER) {
            summary.put("roleLabel", "Project Manager");
            List<UUID> projectIds = projectMemberRepository.findByUserId(userId).stream()
                    .map(ProjectMember::getProjectId).distinct().toList();
            List<Project> managedProjects = projectIds.isEmpty() ? List.of() :
                    projectRepository.findAllById(projectIds).stream().filter(p -> !p.isArchived()).toList();
            long active = managedProjects.stream()
                    .filter(p -> p.getStatus() == ProjectStatus.IN_PROGRESS || p.getStatus() == ProjectStatus.PLANNING)
                    .count();
            long pendingReviews = projectIds.isEmpty() ? 0 :
                    taskRepository.findByProjectIdIn(projectIds).stream()
                            .filter(t -> t.getStatus() == TaskStatus.SUBMITTED || t.getStatus() == TaskStatus.IN_REVIEW)
                            .count();
            long teamCount = primaryMembership != null
                    ? orgMemberRepository.countByOrganizationId(primaryMembership.getOrganizationId())
                    : 0;
            summary.put("managedProjectsCount", managedProjects.size());
            summary.put("activeProjectsCount", active);
            summary.put("teamMembersCount", teamCount);
            summary.put("pendingReviewsCount", pendingReviews);
        } else if (effectiveRole == Role.EMPLOYEE) {
            summary.put("roleLabel", "Employee");
            long assignedProjects = projectMemberRepository.findByUserId(userId).size();
            List<Task> tasks = taskRepository.findByAssigneeIdOrderByDueDateAscCreatedAtDesc(userId);
            long completed = tasks.stream()
                    .filter(t -> t.getStatus() == TaskStatus.COMPLETED || t.getStatus() == TaskStatus.DONE)
                    .count();
            long pending = tasks.size() - completed;
            long withDeadline = tasks.stream()
                    .filter(t -> (t.getStatus() == TaskStatus.COMPLETED || t.getStatus() == TaskStatus.DONE) && t.getDueDate() != null)
                    .count();
            LocalDate today = LocalDate.now(ZoneOffset.UTC);
            long onTime = tasks.stream()
                    .filter(t -> (t.getStatus() == TaskStatus.COMPLETED || t.getStatus() == TaskStatus.DONE)
                            && t.getDueDate() != null
                            && (t.getCompletedAt() == null || !t.getCompletedAt().atZone(ZoneOffset.UTC).toLocalDate().isAfter(t.getDueDate())))
                    .count();
            int onTimeRate = withDeadline > 0 ? (int) Math.round((onTime * 100.0) / withDeadline) : 100;
            summary.put("assignedProjectsCount", assignedProjects);
            summary.put("assignedTasksCount", tasks.size());
            summary.put("completedTasksCount", completed);
            summary.put("pendingTasksCount", pending);
            summary.put("onTimeRate", tasks.isEmpty() ? 0 : onTimeRate);
            summary.put("asOf", today.toString());
        } else if (effectiveRole == Role.CLIENT) {
            summary.put("roleLabel", "Client");
            ClientProfile cp = clientProfileRepository.findByUserId(userId).orElse(null);
            String approvalStatus = cp != null ? cp.getApprovalStatus() : "PENDING";
            List<ConnectedOrgItem> connected = loadConnectedOrganizations(userId);
            long approvedCount = connected.stream().filter(c -> "APPROVED".equals(c.getStatus())).count();
            List<UUID> projectIds = projectMemberRepository.findByUserId(userId).stream()
                    .map(ProjectMember::getProjectId).distinct().toList();
            long activeProjects = projectIds.isEmpty() ? 0 :
                    projectRepository.findAllById(projectIds).stream()
                            .filter(p -> !p.isArchived() && p.getStatus() != ProjectStatus.COMPLETED && p.getStatus() != ProjectStatus.CANCELLED)
                            .count();
            long reportCount = projectIds.isEmpty() ? 0 :
                    monthlyReportRepository.findByProjectIdInAndPublishedTrueOrderByReportMonthDesc(projectIds).size();
            summary.put("approvalStatus", approvalStatus);
            summary.put("companyName", user.getCompanyName() != null ? user.getCompanyName() : (cp != null ? cp.getCompanyName() : null));
            summary.put("connectedOrganizationsCount", approvedCount);
            summary.put("activeProjectsCount", activeProjects);
            summary.put("monthlyReportsCount", reportCount);
        }

        return summary;
    }

    private List<ConnectedOrgItem> loadConnectedOrganizations(UUID clientUserId) {
        List<ClientOrganizationAccess> accesses = clientAccessRepository.findByClientUserIdOrderByCreatedAtDesc(clientUserId);
        if (accesses.isEmpty()) return List.of();
        Map<UUID, String> orgNames = organizationRepository.findAllById(
                        accesses.stream().map(ClientOrganizationAccess::getOrganizationId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Organization::getId, Organization::getName));
        return accesses.stream()
                .map(a -> ConnectedOrgItem.builder()
                        .organizationId(a.getOrganizationId())
                        .organizationName(orgNames.getOrDefault(a.getOrganizationId(), "Organization"))
                        .status(a.getStatus().name())
                        .build())
                .toList();
    }

    private UUID resolveCurrentFamilyId(UUID userId, String rawRefreshToken) {
        if (!StringUtils.hasText(rawRefreshToken)) return null;
        String hash = TokenHashUtil.sha256(rawRefreshToken.trim());
        return refreshTokenRepository.findByTokenHash(hash)
                .filter(rt -> userId.equals(rt.getUserId()))
                .map(RefreshToken::getFamilyId)
                .orElse(null);
    }

    private String parseDeviceLabel(String ua) {
        if (!StringUtils.hasText(ua)) return "Unknown Device";
        String lower = ua.toLowerCase(Locale.ROOT);
        String browser = "Browser";
        if (lower.contains("edg/")) browser = "Microsoft Edge";
        else if (lower.contains("chrome/") && !lower.contains("chromium")) browser = "Google Chrome";
        else if (lower.contains("firefox/")) browser = "Firefox";
        else if (lower.contains("safari/") && !lower.contains("chrome/")) browser = "Safari";
        else if (lower.contains("postman")) browser = "API Client";

        String os = "Unknown OS";
        if (lower.contains("windows")) os = "Windows";
        else if (lower.contains("mac os") || lower.contains("macintosh")) os = "macOS";
        else if (lower.contains("android")) os = "Android";
        else if (lower.contains("iphone") || lower.contains("ipad") || lower.contains("ios")) os = "iOS";
        else if (lower.contains("linux")) os = "Linux";

        return browser + " · " + os;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
