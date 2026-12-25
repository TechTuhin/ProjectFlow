package com.projectflow.organization;

import com.projectflow.audit.AuditService;
import com.projectflow.common.Enums.*;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.JoinRequestDtos.*;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EmployeeJoinRequestService {

    private static final Set<OrgRole> ALLOWED_REQUEST_ROLES = Set.of(
            OrgRole.EMPLOYEE,
            OrgRole.PROJECT_MANAGER,
            OrgRole.MARKETING_MANAGER,
            OrgRole.TEAM_MEMBER
    );

    private static final Set<OrgRole> ALLOWED_APPROVAL_ROLES = Set.of(
            OrgRole.CEO,
            OrgRole.PROJECT_MANAGER,
            OrgRole.MARKETING_MANAGER,
            OrgRole.EMPLOYEE,
            OrgRole.TEAM_MEMBER
    );

    private final EmployeeJoinRequestRepository joinRequestRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository memberRepository;
    private final OrganizationAccessService accessService;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AuditService auditService;
    private final AppProperties appProperties;

    @Transactional(readOnly = true)
    public List<PublicOrganizationItem> listOrganizationsForEmployee(String search) {
        UUID userId = SecurityUtils.currentUserId();
        String needle = StringUtils.hasText(search) ? search.trim().toLowerCase() : null;

        Map<UUID, OrgRole> membershipByOrg = memberRepository.findByUserId(userId).stream()
                .collect(Collectors.toMap(OrganizationMember::getOrganizationId, OrganizationMember::getRole, (a, b) -> a));

        Map<UUID, EmployeeJoinRequest> latestRequestByOrg = new LinkedHashMap<>();
        for (EmployeeJoinRequest req : joinRequestRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
            latestRequestByOrg.putIfAbsent(req.getOrganizationId(), req);
        }

        return organizationRepository.findAll().stream()
                .filter(Organization::isActive)
                .filter(o -> o.getVerificationStatus() == OrgVerificationStatus.ACTIVE)
                .filter(o -> needle == null
                        || o.getName().toLowerCase().contains(needle)
                        || (o.getOrganizationType() != null && o.getOrganizationType().toLowerCase().contains(needle))
                        || (o.getDescription() != null && o.getDescription().toLowerCase().contains(needle)))
                .sorted(Comparator.comparing(Organization::getName, String.CASE_INSENSITIVE_ORDER))
                .map(o -> {
                    EmployeeJoinRequest latest = latestRequestByOrg.get(o.getId());
                    return PublicOrganizationItem.builder()
                            .id(o.getId())
                            .name(o.getName())
                            .slug(o.getSlug())
                            .description(o.getDescription())
                            .organizationType(o.getOrganizationType())
                            .country(o.getCountry())
                            .city(o.getCity())
                            .website(o.getWebsite())
                            .logoUrl(o.getLogoUrl())
                            .myMembershipRole(membershipByOrg.get(o.getId()))
                            .myJoinRequestId(latest != null ? latest.getId() : null)
                            .myJoinRequestStatus(latest != null ? latest.getStatus() : null)
                            .myRequestedRole(latest != null ? latest.getRequestedRole() : null)
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<JoinRequestResponse> listMyRequests() {
        UUID userId = SecurityUtils.currentUserId();
        List<EmployeeJoinRequest> requests = joinRequestRepository.findByUserIdOrderByCreatedAtDesc(userId);
        return mapResponses(requests);
    }

    @Transactional
    public JoinRequestResponse createRequest(CreateJoinRequest req) {
        User user = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.unauthorized("User not found"));

        if (user.getRole() == Role.CLIENT) {
            throw ApiException.forbidden("Client accounts must use the Client Portal to request organization access");
        }
        if (user.getRole() == Role.SUPER_ADMIN) {
            throw ApiException.forbidden("Super Admin accounts do not submit employee join requests");
        }

        validateAllowedJoinRole(req.getRequestedRole(), "Requested role");

        Organization org = organizationRepository.findById(req.getOrganizationId())
                .filter(o -> o.isActive() && o.getVerificationStatus() == OrgVerificationStatus.ACTIVE)
                .orElseThrow(() -> ApiException.notFound("Active organization not found"));

        if (memberRepository.existsByOrganizationIdAndUserId(org.getId(), user.getId())) {
            throw ApiException.conflict("You are already a member of " + org.getName());
        }
        if (joinRequestRepository.existsByOrganizationIdAndUserIdAndStatus(org.getId(), user.getId(), JoinRequestStatus.PENDING)) {
            throw ApiException.conflict("You already have a pending join request for " + org.getName());
        }

        EmployeeJoinRequest saved = joinRequestRepository.save(EmployeeJoinRequest.builder()
                .organizationId(org.getId())
                .userId(user.getId())
                .requestedRole(req.getRequestedRole())
                .message(StringUtils.hasText(req.getMessage()) ? req.getMessage().trim() : null)
                .status(JoinRequestStatus.PENDING)
                .build());

        String roleLabel = formatOrgRoleLabel(req.getRequestedRole());
        memberRepository.findByOrganizationId(org.getId()).stream()
                .filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN)
                .forEach(admin -> notificationService.notify(
                        org.getId(), admin.getUserId(), user.getId(),
                        NotificationType.JOIN_REQUEST_SUBMITTED,
                        "Join request: " + user.getFullName() + " (" + roleLabel + ")",
                        user.getFullName() + " (" + user.getEmail() + ") requested to join "
                                + org.getName() + " as " + roleLabel + ".",
                        "JOIN_REQUEST", saved.getId()));

        auditService.log(org.getId(), user.getId(), user.getEmail(),
                "JOIN_REQUEST_SUBMITTED", "EMPLOYEE_JOIN_REQUEST", saved.getId(),
                "Requested to join '" + org.getName() + "' as " + req.getRequestedRole(), null);

        return mapResponses(List.of(saved)).get(0);
    }

    @Transactional
    public JoinRequestResponse cancelRequest(UUID requestId) {
        UUID userId = SecurityUtils.currentUserId();
        EmployeeJoinRequest req = joinRequestRepository.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Join request not found"));
        if (!req.getUserId().equals(userId)) {
            throw ApiException.forbidden("You can only cancel your own join requests");
        }
        if (req.getStatus() != JoinRequestStatus.PENDING) {
            throw ApiException.badRequest("Only pending join requests can be cancelled");
        }
        req.setStatus(JoinRequestStatus.CANCELLED);
        req = joinRequestRepository.save(req);

        auditService.log(req.getOrganizationId(), userId, SecurityUtils.currentUser().getEmail(),
                "JOIN_REQUEST_CANCELLED", "EMPLOYEE_JOIN_REQUEST", req.getId(),
                "Cancelled join request", null);

        return mapResponses(List.of(req)).get(0);
    }

    @Transactional(readOnly = true)
    public List<JoinRequestResponse> listOrgRequests(UUID orgId) {
        accessService.requireOrgAdminOrCeo(orgId);
        List<EmployeeJoinRequest> requests = joinRequestRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId);
        return mapResponses(requests);
    }

    @Transactional
    public JoinRequestResponse approveRequest(UUID orgId, UUID requestId, ReviewJoinRequest review) {
        accessService.requireOrgAdminOrCeo(orgId);
        Organization org = accessService.requireActiveOrganization(orgId);
        EmployeeJoinRequest req = joinRequestRepository.findById(requestId)
                .filter(r -> r.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Join request not found"));

        if (req.getStatus() != JoinRequestStatus.PENDING) {
            throw ApiException.badRequest("Only pending join requests can be approved");
        }

        OrgRole assignedOrgRole = (review != null && review.getApprovedRole() != null)
                ? review.getApprovedRole()
                : req.getRequestedRole();
        validateAllowedApprovalRole(assignedOrgRole);

        User applicant = userRepository.findById(req.getUserId())
                .orElseThrow(() -> ApiException.notFound("Applicant user not found"));
        UUID reviewerId = SecurityUtils.currentUserId();
        String note = (review != null && StringUtils.hasText(review.getNote())) ? review.getNote().trim() : null;

        if (!memberRepository.existsByOrganizationIdAndUserId(orgId, applicant.getId())) {
            if (assignedOrgRole == OrgRole.CEO
                    && memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.CEO) >= 1) {
                throw ApiException.conflict("This organization already has a CEO. Each organization can have exactly 1 CEO.");
            }
            memberRepository.save(OrganizationMember.builder()
                    .organizationId(orgId)
                    .userId(applicant.getId())
                    .role(assignedOrgRole)
                    .invitedBy(reviewerId)
                    .build());
        }

        // Sync base user role to approved workspace role without ever modifying SUPER_ADMIN or ORGANIZATION_ADMIN
        if (applicant.getRole() != Role.SUPER_ADMIN && applicant.getRole() != Role.ORGANIZATION_ADMIN) {
            if (assignedOrgRole == OrgRole.CEO) {
                applicant.setRole(Role.CEO);
                userRepository.save(applicant);
            } else if (assignedOrgRole == OrgRole.PROJECT_MANAGER && applicant.getRole() != Role.CEO) {
                applicant.setRole(Role.PROJECT_MANAGER);
                userRepository.save(applicant);
            } else if (assignedOrgRole == OrgRole.MARKETING_MANAGER && applicant.getRole() != Role.CEO) {
                applicant.setRole(Role.MARKETING_MANAGER);
                userRepository.save(applicant);
            }
        }

        req.setStatus(JoinRequestStatus.APPROVED);
        req.setReviewedBy(reviewerId);
        req.setReviewedAt(Instant.now());
        req.setReviewNote(note);
        req = joinRequestRepository.save(req);

        String roleLabel = formatOrgRoleLabel(assignedOrgRole);
        notificationService.notify(orgId, applicant.getId(), reviewerId,
                NotificationType.JOIN_REQUEST_APPROVED,
                "Welcome to " + org.getName() + "!",
                "Your request to join " + org.getName() + " was approved as " + roleLabel + "."
                        + (note != null ? " Note: " + note : ""),
                "ORGANIZATION", orgId);

        String workspacePath = assignedOrgRole == OrgRole.CEO
                ? "/executive/dashboard"
                : assignedOrgRole == OrgRole.PROJECT_MANAGER
                ? "/project-manager/dashboard"
                : assignedOrgRole == OrgRole.MARKETING_MANAGER
                ? "/client/dashboard"
                : "/employee/dashboard";
        emailService.sendJoinRequestDecisionEmail(
                applicant.getEmail(),
                applicant.getFullName(),
                org.getName(),
                roleLabel,
                true,
                note,
                appProperties.getFrontendUrl() + workspacePath);

        auditService.log(orgId, reviewerId, SecurityUtils.currentUser().getEmail(),
                "JOIN_REQUEST_APPROVED", "EMPLOYEE_JOIN_REQUEST", req.getId(),
                "Approved " + applicant.getEmail() + " as " + assignedOrgRole, null);

        return mapResponses(List.of(req)).get(0);
    }

    @Transactional
    public JoinRequestResponse rejectRequest(UUID orgId, UUID requestId, ReviewJoinRequest review) {
        accessService.requireOrgAdminOrCeo(orgId);
        Organization org = accessService.requireActiveOrganization(orgId);
        EmployeeJoinRequest req = joinRequestRepository.findById(requestId)
                .filter(r -> r.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Join request not found"));

        if (req.getStatus() != JoinRequestStatus.PENDING) {
            throw ApiException.badRequest("Only pending join requests can be rejected");
        }

        User applicant = userRepository.findById(req.getUserId()).orElse(null);
        UUID reviewerId = SecurityUtils.currentUserId();
        String note = (review != null && StringUtils.hasText(review.getNote())) ? review.getNote().trim() : null;

        req.setStatus(JoinRequestStatus.REJECTED);
        req.setReviewedBy(reviewerId);
        req.setReviewedAt(Instant.now());
        req.setReviewNote(note);
        req = joinRequestRepository.save(req);

        String roleLabel = formatOrgRoleLabel(req.getRequestedRole());
        if (applicant != null) {
            notificationService.notify(orgId, applicant.getId(), reviewerId,
                    NotificationType.JOIN_REQUEST_REJECTED,
                    "Join request update: " + org.getName(),
                    "Your request to join " + org.getName() + " as " + roleLabel + " was not approved."
                            + (note != null ? " Note: " + note : ""),
                    "JOIN_REQUEST", req.getId());

            emailService.sendJoinRequestDecisionEmail(
                    applicant.getEmail(),
                    applicant.getFullName(),
                    org.getName(),
                    roleLabel,
                    false,
                    note,
                    appProperties.getFrontendUrl() + "/employee/organizations");
        }

        auditService.log(orgId, reviewerId, SecurityUtils.currentUser().getEmail(),
                "JOIN_REQUEST_REJECTED", "EMPLOYEE_JOIN_REQUEST", req.getId(),
                "Rejected join request" + (applicant != null ? " from " + applicant.getEmail() : ""), null);

        return mapResponses(List.of(req)).get(0);
    }

    private void validateAllowedJoinRole(OrgRole role, String label) {
        if (role == null || !ALLOWED_REQUEST_ROLES.contains(role)) {
            throw ApiException.forbidden(label + " must be EMPLOYEE, PROJECT_MANAGER, MARKETING_MANAGER, or TEAM_MEMBER");
        }
    }

    private void validateAllowedApprovalRole(OrgRole role) {
        if (role == null || !ALLOWED_APPROVAL_ROLES.contains(role)) {
            throw ApiException.forbidden("Approved role must be CEO, PROJECT_MANAGER, MARKETING_MANAGER, EMPLOYEE, or TEAM_MEMBER");
        }
    }

    private List<JoinRequestResponse> mapResponses(List<EmployeeJoinRequest> requests) {
        if (requests.isEmpty()) return List.of();
        Set<UUID> orgIds = requests.stream().map(EmployeeJoinRequest::getOrganizationId).collect(Collectors.toSet());
        Set<UUID> userIds = new HashSet<>();
        for (EmployeeJoinRequest r : requests) {
            userIds.add(r.getUserId());
            if (r.getReviewedBy() != null) userIds.add(r.getReviewedBy());
        }
        Map<UUID, Organization> orgMap = organizationRepository.findAllById(orgIds).stream()
                .collect(Collectors.toMap(Organization::getId, Function.identity()));
        Map<UUID, User> userMap = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        return requests.stream().map(r -> {
            Organization org = orgMap.get(r.getOrganizationId());
            User u = userMap.get(r.getUserId());
            User reviewer = r.getReviewedBy() != null ? userMap.get(r.getReviewedBy()) : null;
            return JoinRequestResponse.builder()
                    .id(r.getId())
                    .organizationId(r.getOrganizationId())
                    .organizationName(org != null ? org.getName() : "Organization")
                    .userId(r.getUserId())
                    .userFullName(u != null ? u.getFullName() : "Unknown")
                    .userEmail(u != null ? u.getEmail() : "")
                    .jobTitle(u != null ? u.getJobTitle() : null)
                    .department(u != null ? u.getDepartment() : null)
                    .requestedRole(r.getRequestedRole())
                    .message(r.getMessage())
                    .status(r.getStatus())
                    .reviewedBy(r.getReviewedBy())
                    .reviewedByName(reviewer != null ? reviewer.getFullName() : null)
                    .reviewedAt(r.getReviewedAt())
                    .reviewNote(r.getReviewNote())
                    .createdAt(r.getCreatedAt())
                    .updatedAt(r.getUpdatedAt())
                    .build();
        }).toList();
    }

    static String formatOrgRoleLabel(OrgRole role) {
        if (role == null) return "Employee";
        return switch (role) {
            case PROJECT_MANAGER -> "Project Manager";
            case MARKETING_MANAGER -> "Client / Marketing Manager";
            case ORGANIZATION_ADMIN -> "Organization Admin";
            case CEO -> "CEO";
            case TEAM_MEMBER -> "Team Member";
            case EMPLOYEE -> "Employee";
        };
    }
}
