package com.projectflow.organization;

import com.projectflow.audit.AuditService;
import com.projectflow.common.Enums.ClientAccessStatus;
import com.projectflow.common.Enums.NotificationType;
import com.projectflow.common.Enums.OrgRole;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.OrganizationDtos.*;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class OrganizationService {

    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository memberRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;
    private final OrganizationAccessService accessService;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AppProperties appProperties;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<OrganizationResponse> listMyOrganizations() {
        UUID userId = SecurityUtils.currentUserId();
        if (SecurityUtils.isSuperAdmin()) {
            return organizationRepository.findAll().stream()
                    .map(org -> toResponse(org, OrgRole.ORGANIZATION_ADMIN))
                    .toList();
        }
        List<OrganizationMember> memberships = memberRepository.findByUserId(userId);
        Map<UUID, OrgRole> roleByOrg = new LinkedHashMap<>();
        memberships.forEach(m -> roleByOrg.put(m.getOrganizationId(), m.getRole()));
        clientAccessRepository.findByClientUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(a -> a.getStatus() == ClientAccessStatus.APPROVED)
                .forEach(a -> roleByOrg.putIfAbsent(a.getOrganizationId(), null));
        return organizationRepository.findAllById(roleByOrg.keySet()).stream()
                .map(org -> toResponse(org, roleByOrg.get(org.getId())))
                .sorted(Comparator.comparing(OrganizationResponse::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional(readOnly = true)
    public OrganizationResponse getOrganization(UUID orgId) {
        OrgRole role = accessService.requireMembership(orgId);
        Organization org = accessService.requireActiveOrganization(orgId);
        return toResponse(org, role);
    }

    @Transactional
    public OrganizationResponse createOrganization(CreateOrganizationRequest request) {
        UUID userId = SecurityUtils.currentUserId();
        String name = request.getName().trim();
        Organization org = Organization.builder()
                .name(name)
                .slug(generateSlug(name))
                .description(request.getDescription())
                .logoUrl(request.getLogoUrl())
                .active(true)
                .createdBy(userId)
                .build();
        org = organizationRepository.save(org);

        OrganizationMember member = OrganizationMember.builder()
                .organizationId(org.getId())
                .userId(userId)
                .role(OrgRole.ORGANIZATION_ADMIN)
                .invitedBy(userId)
                .build();
        memberRepository.save(member);

        auditService.log(org.getId(), userId, SecurityUtils.currentUser().getEmail(),
                "ORG_CREATED", "ORGANIZATION", org.getId(), "Created organization " + org.getName(), null);

        return toResponse(org, OrgRole.ORGANIZATION_ADMIN);
    }

    @Transactional
    public OrganizationResponse updateOrganization(UUID orgId, UpdateOrganizationRequest request) {
        accessService.requireOrgAdmin(orgId);
        Organization org = accessService.requireActiveOrganization(orgId);
        org.setName(request.getName().trim());
        org.setDescription(request.getDescription());
        org.setLogoUrl(request.getLogoUrl());
        if (request.getOrganizationType() != null) org.setOrganizationType(request.getOrganizationType().trim());
        if (request.getPhoneNumber() != null) org.setPhoneNumber(request.getPhoneNumber().trim());
        if (request.getCountry() != null) org.setCountry(request.getCountry().trim());
        if (request.getState() != null) org.setState(request.getState().trim());
        if (request.getCity() != null) org.setCity(request.getCity().trim());
        if (request.getBusinessAddress() != null) org.setBusinessAddress(request.getBusinessAddress().trim());
        if (request.getWebsite() != null) org.setWebsite(request.getWebsite().trim());
        if (request.getTimezone() != null && !request.getTimezone().isBlank()) org.setTimezone(request.getTimezone().trim());
        org = organizationRepository.save(org);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ORG_UPDATED", "ORGANIZATION", orgId, "Updated organization settings and profile", null);
        return toResponse(org, OrgRole.ORGANIZATION_ADMIN);
    }

    @Transactional(readOnly = true)
    public List<MemberResponse> listMembers(UUID orgId) {
        accessService.requireMembership(orgId);
        List<OrganizationMember> members = memberRepository.findByOrganizationId(orgId);
        Map<UUID, User> users = userRepository.findAllById(
                        members.stream().map(OrganizationMember::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));

        return members.stream()
                .map(m -> {
                    User u = users.get(m.getUserId());
                    return MemberResponse.builder()
                            .id(m.getId())
                            .userId(m.getUserId())
                            .fullName(u != null ? u.getFullName() : "Unknown")
                            .email(u != null ? u.getEmail() : "")
                            .jobTitle(u != null ? u.getJobTitle() : null)
                            .role(m.getRole())
                            .joinedAt(m.getJoinedAt())
                            .build();
                })
                .sorted(Comparator.comparing(MemberResponse::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public MemberResponse inviteMember(UUID orgId, InviteMemberRequest request) {
        accessService.requireOrgAdmin(orgId);
        Organization org = accessService.requireActiveOrganization(orgId);
        User user = userRepository.findByEmailIgnoreCase(request.getEmail().trim())
                .orElseThrow(() -> ApiException.notFound("No registered user found with email: " + request.getEmail()));

        if (memberRepository.existsByOrganizationIdAndUserId(orgId, user.getId())) {
            throw ApiException.conflict("User is already a member of this organization");
        }
        if (request.getRole() == OrgRole.CEO
                && memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.CEO) >= 1) {
            throw ApiException.conflict("This organization already has a CEO. Each organization can have exactly 1 CEO.");
        }

        OrganizationMember member = OrganizationMember.builder()
                .organizationId(orgId)
                .userId(user.getId())
                .role(request.getRole())
                .invitedBy(SecurityUtils.currentUserId())
                .build();
        member = memberRepository.save(member);

        notificationService.notify(orgId, user.getId(), SecurityUtils.currentUserId(),
                NotificationType.PROJECT_INVITATION,
                "Added to " + org.getName(),
                "You were added to organization " + org.getName() + " as " + request.getRole(),
                "ORGANIZATION", orgId);

        String roleLabel = EmployeeJoinRequestService.formatOrgRoleLabel(request.getRole());
        String destPath = request.getRole() == OrgRole.PROJECT_MANAGER ? "/project-manager/dashboard"
                : request.getRole() == OrgRole.CEO ? "/executive/dashboard"
                : request.getRole() == OrgRole.MARKETING_MANAGER ? "/client/dashboard"
                : request.getRole() == OrgRole.ORGANIZATION_ADMIN ? "/organization/dashboard"
                : "/employee/dashboard";
        emailService.sendOrganizationInvitationEmail(
                user.getEmail(),
                user.getFullName(),
                org.getName(),
                roleLabel,
                user.getDepartment(),
                appProperties.getFrontendUrl() + destPath,
                0L);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "MEMBER_ADDED", "ORGANIZATION", orgId, "Added " + user.getEmail() + " as " + request.getRole(), null);

        return MemberResponse.builder()
                .id(member.getId())
                .userId(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .jobTitle(user.getJobTitle())
                .role(member.getRole())
                .joinedAt(member.getJoinedAt())
                .build();
    }

    @Transactional
    public MemberResponse updateMemberRole(UUID orgId, UUID userId, UpdateMemberRoleRequest request) {
        accessService.requireOrgAdmin(orgId);
        OrganizationMember member = memberRepository.findByOrganizationIdAndUserId(orgId, userId)
                .orElseThrow(() -> ApiException.notFound("Member not found in organization"));
        if (member.getRole() == OrgRole.ORGANIZATION_ADMIN && request.getRole() != OrgRole.ORGANIZATION_ADMIN) {
            long adminCount = memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.ORGANIZATION_ADMIN);
            if (adminCount <= 1) {
                throw ApiException.badRequest("Cannot demote the last Organization Admin in this organization");
            }
        }
        if (request.getRole() == OrgRole.CEO && member.getRole() != OrgRole.CEO
                && memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.CEO) >= 1) {
            throw ApiException.conflict("This organization already has a CEO. Each organization can have exactly 1 CEO.");
        }
        member.setRole(request.getRole());
        member = memberRepository.save(member);
        User user = userRepository.findById(userId).orElse(null);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "MEMBER_ROLE_UPDATED", "ORGANIZATION", orgId,
                "Updated member " + userId + " role to " + request.getRole(), null);

        return MemberResponse.builder()
                .id(member.getId())
                .userId(userId)
                .fullName(user != null ? user.getFullName() : "Unknown")
                .email(user != null ? user.getEmail() : "")
                .jobTitle(user != null ? user.getJobTitle() : null)
                .role(member.getRole())
                .joinedAt(member.getJoinedAt())
                .build();
    }

    @Transactional
    public void removeMember(UUID orgId, UUID userId) {
        accessService.requireOrgAdmin(orgId);
        OrganizationMember member = memberRepository.findByOrganizationIdAndUserId(orgId, userId)
                .orElseThrow(() -> ApiException.notFound("Member not found"));
        if (member.getRole() == OrgRole.ORGANIZATION_ADMIN) {
            long adminCount = memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.ORGANIZATION_ADMIN);
            if (adminCount <= 1) {
                throw ApiException.badRequest("Cannot remove the last Organization Admin from this organization");
            }
        }
        memberRepository.deleteByOrganizationIdAndUserId(orgId, userId);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "MEMBER_REMOVED", "ORGANIZATION", orgId, "Removed user " + userId, null);
    }

    // --- Teams ---

    @Transactional(readOnly = true)
    public List<TeamResponse> listTeams(UUID orgId) {
        accessService.requireMembership(orgId);
        return teamRepository.findByOrganizationIdOrderByNameAsc(orgId).stream()
                .map(this::toTeamResponse)
                .toList();
    }

    @Transactional
    public TeamResponse createTeam(UUID orgId, CreateTeamRequest request) {
        accessService.requireManagerOrAdmin(orgId);
        if (teamRepository.existsByOrganizationIdAndNameIgnoreCase(orgId, request.getName().trim())) {
            throw ApiException.conflict("A team with this name already exists in the organization");
        }
        Team team = Team.builder()
                .organizationId(orgId)
                .departmentId(request.getDepartmentId())
                .name(request.getName().trim())
                .description(request.getDescription())
                .createdBy(SecurityUtils.currentUserId())
                .build();
        team = teamRepository.save(team);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "TEAM_CREATED", "TEAM", team.getId(), "Created team " + team.getName(), null);
        return toTeamResponse(team);
    }

    @Transactional
    public TeamResponse updateTeam(UUID orgId, UUID teamId, CreateTeamRequest request) {
        accessService.requireManagerOrAdmin(orgId);
        Team team = teamRepository.findById(teamId)
                .filter(t -> t.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        team.setName(request.getName().trim());
        team.setDescription(request.getDescription());
        team = teamRepository.save(team);
        return toTeamResponse(team);
    }

    @Transactional
    public void deleteTeam(UUID orgId, UUID teamId) {
        accessService.requireOrgAdmin(orgId);
        Team team = teamRepository.findById(teamId)
                .filter(t -> t.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        teamRepository.delete(team);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "TEAM_DELETED", "TEAM", teamId, "Deleted team " + team.getName(), null);
    }

    @Transactional
    public TeamResponse addTeamMember(UUID orgId, UUID teamId, UUID userId) {
        accessService.requireManagerOrAdmin(orgId);
        Team team = teamRepository.findById(teamId)
                .filter(t -> t.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        if (!accessService.isMember(orgId, userId)) {
            throw ApiException.badRequest("User must be a member of the organization first");
        }
        if (!teamMemberRepository.existsByTeamIdAndUserId(teamId, userId)) {
            teamMemberRepository.save(TeamMember.builder().teamId(teamId).userId(userId).build());
        }
        return toTeamResponse(team);
    }

    @Transactional
    public TeamResponse removeTeamMember(UUID orgId, UUID teamId, UUID userId) {
        accessService.requireManagerOrAdmin(orgId);
        Team team = teamRepository.findById(teamId)
                .filter(t -> t.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        teamMemberRepository.deleteByTeamIdAndUserId(teamId, userId);
        return toTeamResponse(team);
    }

    private OrganizationResponse toResponse(Organization org, OrgRole myRole) {
        return OrganizationResponse.builder()
                .id(org.getId())
                .name(org.getName())
                .slug(org.getSlug())
                .description(org.getDescription())
                .logoUrl(org.getLogoUrl())
                .organizationType(org.getOrganizationType())
                .officialEmail(org.getOfficialEmail())
                .phoneNumber(org.getPhoneNumber())
                .country(org.getCountry())
                .state(org.getState())
                .city(org.getCity())
                .businessAddress(org.getBusinessAddress())
                .website(org.getWebsite())
                .timezone(org.getTimezone())
                .verificationStatus(org.getVerificationStatus() != null ? org.getVerificationStatus().name() : "ACTIVE")
                .active(org.isActive())
                .myRole(myRole)
                .memberCount(memberRepository.countByOrganizationId(org.getId()))
                .createdAt(org.getCreatedAt())
                .build();
    }

    private TeamResponse toTeamResponse(Team team) {
        List<TeamMember> tms = teamMemberRepository.findByTeamId(team.getId());
        Map<UUID, User> users = userRepository.findAllById(tms.stream().map(TeamMember::getUserId).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        List<TeamMemberResponse> members = tms.stream().map(tm -> {
            User u = users.get(tm.getUserId());
            return TeamMemberResponse.builder()
                    .userId(tm.getUserId())
                    .fullName(u != null ? u.getFullName() : "Unknown")
                    .email(u != null ? u.getEmail() : "")
                    .jobTitle(u != null ? u.getJobTitle() : null)
                    .joinedAt(tm.getJoinedAt())
                    .build();
        }).toList();

        return TeamResponse.builder()
                .id(team.getId())
                .organizationId(team.getOrganizationId())
                .departmentId(team.getDepartmentId())
                .name(team.getName())
                .description(team.getDescription())
                .members(members)
                .createdAt(team.getCreatedAt())
                .build();
    }

    private String generateSlug(String name) {
        String base = name.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (base.isBlank()) base = "org";
        String candidate = base;
        int suffix = 1;
        while (organizationRepository.existsBySlug(candidate)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }
}
