package com.projectflow.auth;

import com.projectflow.audit.AuditService;
import com.projectflow.auth.AuthDtos.AuthResponse;
import com.projectflow.auth.RegistrationDtos.*;
import com.projectflow.client.ClientProfile;
import com.projectflow.client.ClientProfileRepository;
import com.projectflow.common.Enums.*;
import com.projectflow.common.MaintenanceModeService;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.*;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserDtos.UserResponse;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class RegistrationService {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository memberRepository;
    private final OrganizationInvitationRepository invitationRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final ClientProfileRepository clientProfileRepository;
    private final EmailVerificationTokenRepository verificationTokenRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final OrganizationAccessService orgAccessService;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final AppProperties appProperties;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final MaintenanceModeService maintenanceModeService;

    // ---------------------------------------------------------
    // A. ORGANIZATION REGISTRATION
    // ---------------------------------------------------------
    @Transactional
    public RegistrationResult registerOrganization(RegisterOrganizationRequest req, String userAgent, String ip) {
        PasswordPolicyValidator.validateConfirmationRequired(req.getPassword(), req.getConfirmPassword());

        String officialEmail = req.getOfficialEmail().trim().toLowerCase();
        String adminEmail = req.getAdminEmail().trim().toLowerCase();

        if (organizationRepository.existsByOfficialEmailIgnoreCase(officialEmail)) {
            throw ApiException.conflict("An organization with this official business email already exists");
        }
        if (userRepository.existsByEmailIgnoreCase(adminEmail)) {
            throw ApiException.conflict("An account with this work email already exists");
        }

        // Create organization in PENDING_VERIFICATION state
        Organization org = organizationRepository.save(Organization.builder()
                .name(req.getOrganizationName().trim())
                .slug(generateUniqueSlug(req.getOrganizationName().trim()))
                .organizationType(req.getOrganizationType().trim())
                .officialEmail(officialEmail)
                .phoneNumber(req.getPhoneNumber().trim())
                .country(req.getCountry().trim())
                .state(req.getState().trim())
                .city(req.getCity().trim())
                .businessAddress(req.getBusinessAddress().trim())
                .website(trimOrNull(req.getWebsite()))
                .logoUrl(trimOrNull(req.getLogoUrl()))
                .verificationStatus(OrgVerificationStatus.PENDING_VERIFICATION)
                .active(false)
                .build());

        // Create initial ORGANIZATION_ADMIN (never SUPER_ADMIN or CEO via public registration)
        User admin = userRepository.save(User.builder()
                .email(adminEmail)
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .fullName(req.getAdminFullName().trim())
                .role(Role.ORGANIZATION_ADMIN)
                .phoneNumber(req.getPhoneNumber().trim())
                .country(req.getCountry().trim())
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(false)
                .build());

        org.setCreatedBy(admin.getId());
        organizationRepository.save(org);

        memberRepository.save(OrganizationMember.builder()
                .organizationId(org.getId())
                .userId(admin.getId())
                .role(OrgRole.ORGANIZATION_ADMIN)
                .invitedBy(admin.getId())
                .build());

        String rawToken = createVerificationToken(admin, org.getId());
        String verifyLink = appProperties.getFrontendUrl() + "/verify-email?token=" + rawToken + "&type=organization";
        emailService.sendWelcomeEmail(admin.getEmail(), admin.getFullName());
        emailService.sendVerificationEmail(admin.getEmail(), admin.getFullName(), verifyLink);
        if (!officialEmail.equalsIgnoreCase(admin.getEmail())) {
            emailService.sendVerificationEmail(officialEmail, org.getName(), verifyLink);
        }

        auditService.log(org.getId(), admin.getId(), admin.getEmail(),
                "ORGANIZATION_REGISTERED", "ORGANIZATION", org.getId(),
                "Registered organization '" + org.getName() + "' (PENDING_VERIFICATION)", ip);

        return RegistrationResult.builder()
                .message("Organization registered. Please verify your email address to activate your workspace.")
                .emailVerificationRequired(true)
                .organizationId(org.getId())
                .organizationName(org.getName())
                .organizationStatus(org.getVerificationStatus())
                .user(UserResponse.from(admin))
                .auth(null)
                .build();
    }

    @Transactional
    public RegistrationResult verifyOrganizationEmail(String rawToken, String userAgent, String ip) {
        EmailVerificationToken token = requireValidVerificationToken(rawToken);
        token.setUsedAt(Instant.now());
        verificationTokenRepository.save(token);

        User user = userRepository.findById(token.getUserId())
                .orElseThrow(() -> ApiException.notFound("Account not found"));
        user.setEmailVerified(true);
        user.setEmailVerificationTokenHash(null);
        user.setEmailVerificationExpiresAt(null);
        user = userRepository.save(user);

        Organization org = null;
        if (token.getOrganizationId() != null) {
            org = organizationRepository.findById(token.getOrganizationId()).orElse(null);
            if (org != null) {
                org.setVerificationStatus(OrgVerificationStatus.ACTIVE);
                org.setActive(true);
                org = organizationRepository.save(org);
            }
        }

        auditService.log(org != null ? org.getId() : null, user.getId(), user.getEmail(),
                "ORGANIZATION_EMAIL_VERIFIED", "ORGANIZATION", org != null ? org.getId() : user.getId(),
                "Verified email and activated organization workspace", ip);

        AuthResponse auth = issueTokens(user, UUID.randomUUID(), userAgent, ip);
        return RegistrationResult.builder()
                .message("Email verified and organization workspace activated.")
                .emailVerificationRequired(false)
                .organizationId(org != null ? org.getId() : null)
                .organizationName(org != null ? org.getName() : null)
                .organizationStatus(org != null ? org.getVerificationStatus() : null)
                .user(UserResponse.from(user))
                .auth(auth)
                .build();
    }

    // ---------------------------------------------------------
    // B. INVITATIONS & USER REGISTRATION
    // ---------------------------------------------------------
    @Transactional
    public InvitationCreatedResponse createInvitation(UUID orgId, CreateInvitationRequest req, String ip) {
        orgAccessService.requireOrgAdmin(orgId);
        Organization org = orgAccessService.requireActiveOrganization(orgId);

        if (req.getInvitedRole() == Role.SUPER_ADMIN) {
            throw ApiException.forbidden("SUPER_ADMIN role cannot be granted via invitation");
        }
        if (req.getInvitedRole() == Role.CEO
                && memberRepository.countByOrganizationIdAndRole(orgId, OrgRole.CEO) >= 1) {
            throw ApiException.conflict("This organization already has a CEO. Each organization can have exactly 1 CEO.");
        }
        if (req.getInvitationType() == InvitationType.USER && req.getInvitedRole() == Role.CLIENT) {
            throw ApiException.badRequest("Use invitationType=CLIENT when inviting an external client");
        }
        if (req.getInvitationType() == InvitationType.CLIENT && req.getInvitedRole() != Role.CLIENT) {
            throw ApiException.badRequest("CLIENT invitations must assign the CLIENT role");
        }

        String rawToken = TokenHashUtil.generateSecureToken();
        long expiryHours = req.getExpiresInHours() != null && req.getExpiresInHours() > 0
                ? Math.min(req.getExpiresInHours(), 720L)
                : appProperties.getAuth().getInvitationExpiryHours();
        Instant expiresAt = Instant.now().plus(expiryHours, ChronoUnit.HOURS);

        OrganizationInvitation inv = invitationRepository.save(OrganizationInvitation.builder()
                .organizationId(orgId)
                .email(trimOrNullLower(req.getEmail()))
                .invitedRole(req.getInvitedRole())
                .invitationType(req.getInvitationType())
                .tokenHash(TokenHashUtil.sha256(rawToken))
                .department(trimOrNull(req.getDepartment()))
                .jobDesignation(trimOrNull(req.getJobDesignation()))
                .createdBy(SecurityUtils.currentUserId())
                .expiresAt(expiresAt)
                .build());

        String typeParam = req.getInvitationType() == InvitationType.CLIENT ? "client" : "user";
        String link = appProperties.getFrontendUrl() + "/register?type=" + typeParam + "&invite=" + rawToken;

        boolean emailSent = false;
        if (StringUtils.hasText(inv.getEmail())) {
            String roleLabel = formatRoleLabel(inv.getInvitedRole());
            emailService.sendOrganizationInvitationEmail(
                    inv.getEmail(),
                    inv.getEmail(),
                    org.getName(),
                    roleLabel,
                    inv.getDepartment(),
                    link,
                    expiryHours);
            emailSent = true;
        }

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "INVITATION_CREATED", "ORGANIZATION_INVITATION", inv.getId(),
                "Created " + inv.getInvitationType() + " invitation for role " + inv.getInvitedRole()
                        + (emailSent ? " (emailed to " + inv.getEmail() + ")" : ""), ip);

        return InvitationCreatedResponse.builder()
                .id(inv.getId())
                .organizationId(orgId)
                .organizationName(org.getName())
                .email(inv.getEmail())
                .invitedRole(inv.getInvitedRole())
                .invitationType(inv.getInvitationType())
                .invitationCode(rawToken)
                .invitationLink(link)
                .emailSent(emailSent)
                .expiresAt(expiresAt)
                .build();
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> listInvitations(UUID orgId) {
        orgAccessService.requireOrgAdmin(orgId);
        return invitationRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .map(i -> InvitationResponse.builder()
                        .id(i.getId())
                        .organizationId(i.getOrganizationId())
                        .email(i.getEmail())
                        .invitedRole(i.getInvitedRole())
                        .invitationType(i.getInvitationType())
                        .department(i.getDepartment())
                        .jobDesignation(i.getJobDesignation())
                        .revoked(i.isRevoked())
                        .acceptedAt(i.getAcceptedAt())
                        .expiresAt(i.getExpiresAt())
                        .createdAt(i.getCreatedAt())
                        .build())
                .toList();
    }

    @Transactional
    public void revokeInvitation(UUID orgId, UUID invitationId, String ip) {
        orgAccessService.requireOrgAdmin(orgId);
        OrganizationInvitation inv = invitationRepository.findById(invitationId)
                .filter(i -> i.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Invitation not found"));
        inv.setRevoked(true);
        inv.setRevokedAt(Instant.now());
        invitationRepository.save(inv);
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "INVITATION_REVOKED", "ORGANIZATION_INVITATION", inv.getId(), "Revoked invitation", ip);
    }

    @Transactional(readOnly = true)
    public InvitationPreviewResponse previewInvitation(String rawToken) {
        OrganizationInvitation inv = requireUsableInvitation(rawToken, null);
        Organization org = organizationRepository.findById(inv.getOrganizationId())
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        return InvitationPreviewResponse.builder()
                .organizationName(org.getName())
                .email(inv.getEmail())
                .invitedRole(inv.getInvitedRole())
                .invitationType(inv.getInvitationType())
                .department(inv.getDepartment())
                .jobDesignation(inv.getJobDesignation())
                .expiresAt(inv.getExpiresAt())
                .build();
    }

    @Transactional
    public RegistrationResult registerUserWithInvitation(RegisterUserRequest req, String ip) {
        PasswordPolicyValidator.validateConfirmationRequired(req.getPassword(), req.getConfirmPassword());

        String email = req.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("An account with this email already exists");
        }

        boolean hasInvite = StringUtils.hasText(req.getInvitationToken());
        OrganizationInvitation inv = null;
        Organization org = null;
        Role assignedRole = Role.EMPLOYEE;

        if (hasInvite) {
            inv = requireUsableInvitation(req.getInvitationToken(), InvitationType.USER);
            if (StringUtils.hasText(inv.getEmail()) && !inv.getEmail().equalsIgnoreCase(email)) {
                throw ApiException.badRequest("This invitation was issued for a different email address");
            }
            org = organizationRepository.findById(inv.getOrganizationId())
                    .orElseThrow(() -> ApiException.notFound("Organization not found"));
            // Never trust role supplied by frontend — strictly use invitation role
            assignedRole = inv.getInvitedRole();
        }

        User user = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .fullName(req.getFullName().trim())
                .role(assignedRole)
                .department(StringUtils.hasText(req.getDepartment())
                        ? req.getDepartment().trim()
                        : (inv != null ? inv.getDepartment() : null))
                .jobTitle(StringUtils.hasText(req.getJobDesignation())
                        ? req.getJobDesignation().trim()
                        : (inv != null ? inv.getJobDesignation() : null))
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(false)
                .build());

        if (inv != null && org != null) {
            OrgRole orgRole = toOrgRole(assignedRole);
            memberRepository.save(OrganizationMember.builder()
                    .organizationId(org.getId())
                    .userId(user.getId())
                    .role(orgRole)
                    .invitedBy(inv.getCreatedBy())
                    .build());

            inv.setAcceptedAt(Instant.now());
            inv.setAcceptedBy(user.getId());
            invitationRepository.save(inv);
        }

        String rawVerify = createVerificationToken(user, null);
        String verifyLink = appProperties.getFrontendUrl() + "/verify-email?token=" + rawVerify;
        emailService.sendWelcomeEmail(user.getEmail(), user.getFullName());
        emailService.sendVerificationEmail(user.getEmail(), user.getFullName(), verifyLink);

        auditService.log(org != null ? org.getId() : null, user.getId(), user.getEmail(),
                org != null ? "USER_REGISTERED_BY_INVITE" : "EMPLOYEE_REGISTERED_SELF",
                "USER", user.getId(),
                org != null
                        ? "Joined '" + org.getName() + "' with invited role " + assignedRole
                        : "Registered employee account (pending organization join request)",
                ip);

        return RegistrationResult.builder()
                .message(org != null
                        ? "Account created and linked to " + org.getName() + ". Please verify your email address before signing in."
                        : "Account created. Verify your email, sign in, and request to join an organization from your dashboard.")
                .emailVerificationRequired(true)
                .organizationId(org != null ? org.getId() : null)
                .organizationName(org != null ? org.getName() : null)
                .organizationStatus(org != null ? org.getVerificationStatus() : null)
                .user(UserResponse.from(user))
                .auth(null)
                .build();
    }

    @Transactional
    public RegistrationResult acceptInvitationForAuthenticatedUser(AcceptInvitationRequest req, String ip) {
        User user = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.unauthorized("User not found"));
        OrganizationInvitation inv = requireUsableInvitation(req.getInvitationToken(), null);
        if (StringUtils.hasText(inv.getEmail()) && !inv.getEmail().equalsIgnoreCase(user.getEmail())) {
            throw ApiException.badRequest("This invitation was issued for a different email address");
        }
        Organization org = organizationRepository.findById(inv.getOrganizationId())
                .orElseThrow(() -> ApiException.notFound("Organization not found"));

        if (inv.getInvitationType() == InvitationType.CLIENT) {
            ClientOrganizationAccess access = clientAccessRepository
                    .findByOrganizationIdAndClientUserId(org.getId(), user.getId())
                    .orElseGet(() -> ClientOrganizationAccess.builder()
                            .organizationId(org.getId())
                            .clientUserId(user.getId())
                            .build());
            access.setStatus(ClientAccessStatus.APPROVED);
            access.setInvitationId(inv.getId());
            access.setApprovedAt(Instant.now());
            clientAccessRepository.save(access);
        } else if (!memberRepository.existsByOrganizationIdAndUserId(org.getId(), user.getId())) {
            memberRepository.save(OrganizationMember.builder()
                    .organizationId(org.getId())
                    .userId(user.getId())
                    .role(toOrgRole(inv.getInvitedRole()))
                    .invitedBy(inv.getCreatedBy())
                    .build());
        }

        inv.setAcceptedAt(Instant.now());
        inv.setAcceptedBy(user.getId());
        invitationRepository.save(inv);

        auditService.log(org.getId(), user.getId(), user.getEmail(),
                "INVITATION_ACCEPTED", "ORGANIZATION_INVITATION", inv.getId(),
                "Accepted " + inv.getInvitationType() + " invitation", ip);

        return RegistrationResult.builder()
                .message("Invitation accepted.")
                .organizationId(org.getId())
                .organizationName(org.getName())
                .organizationStatus(org.getVerificationStatus())
                .user(UserResponse.from(user))
                .build();
    }

    // ---------------------------------------------------------
    // C. CLIENT REGISTRATION & APPROVAL WORKFLOW
    // ---------------------------------------------------------
    @Transactional
    public RegistrationResult registerClient(RegisterClientRequest req, String ip) {
        PasswordPolicyValidator.validateConfirmationRequired(req.getPassword(), req.getConfirmPassword());

        String email = req.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("An account with this email already exists");
        }

        OrganizationInvitation inv = null;
        if (StringUtils.hasText(req.getInvitationToken())) {
            inv = requireUsableInvitation(req.getInvitationToken(), InvitationType.CLIENT);
            if (StringUtils.hasText(inv.getEmail()) && !inv.getEmail().equalsIgnoreCase(email)) {
                throw ApiException.badRequest("This client invitation was issued for a different email address");
            }
        }

        User client = userRepository.save(User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .fullName(req.getFullName().trim())
                .companyName(trimOrNull(req.getCompanyName()))
                .phoneNumber(trimOrNull(req.getPhoneNumber()))
                .country(req.getCountry().trim())
                .role(Role.CLIENT)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(false)
                .build());

        UUID orgId = null;
        String orgName = null;
        ClientAccessStatus accessStatus = null;

        if (inv != null) {
            Organization org = organizationRepository.findById(inv.getOrganizationId()).orElseThrow();
            orgId = org.getId();
            orgName = org.getName();
            accessStatus = ClientAccessStatus.APPROVED;

            clientProfileRepository.save(ClientProfile.builder()
                    .userId(client.getId())
                    .companyName(trimOrNull(req.getCompanyName()))
                    .phoneNumber(trimOrNull(req.getPhoneNumber()))
                    .country(req.getCountry().trim())
                    .approvalStatus("APPROVED")
                    .approvedBy(inv.getCreatedBy())
                    .approvedAt(Instant.now())
                    .build());

            clientAccessRepository.save(ClientOrganizationAccess.builder()
                    .organizationId(org.getId())
                    .clientUserId(client.getId())
                    .invitationId(inv.getId())
                    .status(ClientAccessStatus.APPROVED)
                    .approvedBy(inv.getCreatedBy())
                    .approvedAt(Instant.now())
                    .build());

            inv.setAcceptedAt(Instant.now());
            inv.setAcceptedBy(client.getId());
            invitationRepository.save(inv);
        } else {
            clientProfileRepository.save(ClientProfile.builder()
                    .userId(client.getId())
                    .companyName(trimOrNull(req.getCompanyName()))
                    .phoneNumber(trimOrNull(req.getPhoneNumber()))
                    .country(req.getCountry().trim())
                    .approvalStatus("PENDING")
                    .build());
        }

        String rawVerify = createVerificationToken(client, null);
        String verifyLink = appProperties.getFrontendUrl() + "/verify-email?token=" + rawVerify;
        emailService.sendWelcomeEmail(client.getEmail(), client.getFullName());
        emailService.sendVerificationEmail(client.getEmail(), client.getFullName(), verifyLink);

        auditService.log(orgId, client.getId(), client.getEmail(),
                "CLIENT_REGISTERED", "USER", client.getId(),
                inv != null ? "Client registered via organization invitation" : "Client registered (pending org connection)", ip);

        return RegistrationResult.builder()
                .message(inv != null
                        ? "Client account created and linked to " + orgName + ". Please verify your email."
                        : "Client account created. Verify your email, then request connection to an organization.")
                .emailVerificationRequired(true)
                .organizationId(orgId)
                .organizationName(orgName)
                .clientAccessStatus(accessStatus)
                .user(UserResponse.from(client))
                .auth(null)
                .build();
    }

    @Transactional
    public ClientAccessResponse requestOrganizationAccess(ClientAccessRequest req, String ip) {
        User client = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.unauthorized("User not found"));
        if (client.getRole() != Role.CLIENT) {
            throw ApiException.forbidden("Only CLIENT accounts can request client organization access");
        }

        Organization org;
        if (req.getOrganizationId() != null) {
            org = organizationRepository.findById(req.getOrganizationId())
                    .orElseThrow(() -> ApiException.notFound("Organization not found"));
        } else if (StringUtils.hasText(req.getOrganizationSlug())) {
            org = organizationRepository.findBySlug(req.getOrganizationSlug().trim().toLowerCase())
                    .orElseThrow(() -> ApiException.notFound("Organization not found"));
        } else {
            throw ApiException.badRequest("Provide organizationId or organizationSlug");
        }

        Optional<ClientOrganizationAccess> existing = clientAccessRepository
                .findByOrganizationIdAndClientUserId(org.getId(), client.getId());
        if (existing.isPresent()) {
            throw ApiException.conflict("An access request already exists for this organization (status=" + existing.get().getStatus() + ")");
        }

        ClientOrganizationAccess access = clientAccessRepository.save(ClientOrganizationAccess.builder()
                .organizationId(org.getId())
                .clientUserId(client.getId())
                .status(ClientAccessStatus.PENDING)
                .requestNote(trimOrNull(req.getNote()))
                .build());

        // Notify org admins
        memberRepository.findByOrganizationId(org.getId()).stream()
                .filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN)
                .forEach(admin -> notificationService.notify(
                        org.getId(), admin.getUserId(), client.getId(),
                        NotificationType.CLIENT_ACCESS_REQUEST,
                        "Client access request: " + client.getFullName(),
                        client.getEmail() + " requested client access to " + org.getName(),
                        "CLIENT_ACCESS", access.getId()));

        auditService.log(org.getId(), client.getId(), client.getEmail(),
                "CLIENT_ACCESS_REQUESTED", "CLIENT_ACCESS", access.getId(), "Requested client access", ip);

        return toClientAccessResponse(access, org, client);
    }

    @Transactional(readOnly = true)
    public List<ClientAccessResponse> listClientAccess(UUID orgId) {
        orgAccessService.requireManagerOrAdmin(orgId);
        Organization org = organizationRepository.findById(orgId).orElseThrow();
        return clientAccessRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .map(a -> toClientAccessResponse(a, org, userRepository.findById(a.getClientUserId()).orElse(null)))
                .toList();
    }

    @Transactional
    public ClientAccessResponse reviewClientAccess(UUID orgId, UUID accessId, ClientAccessStatus newStatus, String ip) {
        orgAccessService.requireOrgAdmin(orgId);
        Organization org = organizationRepository.findById(orgId).orElseThrow();
        ClientOrganizationAccess access = clientAccessRepository.findById(accessId)
                .filter(a -> a.getOrganizationId().equals(orgId))
                .orElseThrow(() -> ApiException.notFound("Client access request not found"));

        access.setStatus(newStatus);
        access.setApprovedBy(SecurityUtils.currentUserId());
        if (newStatus == ClientAccessStatus.APPROVED) {
            access.setApprovedAt(Instant.now());
        }
        access = clientAccessRepository.save(access);

        User client = userRepository.findById(access.getClientUserId()).orElse(null);
        if (client != null && newStatus == ClientAccessStatus.APPROVED) {
            notificationService.notify(orgId, client.getId(), SecurityUtils.currentUserId(),
                    NotificationType.CLIENT_ACCESS_APPROVED,
                    "Access approved: " + org.getName(),
                    "Your client access to " + org.getName() + " has been approved.",
                    "ORGANIZATION", orgId);
        }

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "CLIENT_ACCESS_" + newStatus.name(), "CLIENT_ACCESS", access.getId(),
                "Set client access status to " + newStatus, ip);

        return toClientAccessResponse(access, org, client);
    }

    // ---------------------------------------------------------
    // D. OPTIONAL GOOGLE OAUTH2 (Backend Token Verification)
    // ---------------------------------------------------------
    public GoogleConfigResponse getGoogleConfig() {
        String clientId = appProperties.getGoogle().getClientId();
        boolean enabled = StringUtils.hasText(clientId);
        return GoogleConfigResponse.builder()
                .enabled(enabled)
                .clientId(enabled ? clientId.trim() : "")
                .build();
    }

    @Transactional
    public AuthResponse authenticateWithGoogle(String idToken, Role requestedAccountType, String userAgent, String ip) {
        GoogleTokenVerifier.GoogleIdentity identity = googleTokenVerifier.verify(idToken);
        String sub = identity.sub();
        String email = identity.email();
        String name = identity.name();

        Optional<User> existingOpt = userRepository.findByEmailIgnoreCase(email);
        User user;
        if (existingOpt.isPresent()) {
            user = existingOpt.get();
            // Do NOT auto-link an unlinked LOCAL account solely by matching email string
            if (user.getAuthProvider() != AuthProvider.GOOGLE || !sub.equals(user.getProviderUserId())) {
                throw ApiException.conflict(
                        "An account with this email already exists using a different sign-in method. Please sign in with your password.");
            }
            if (user.getRole() != Role.EMPLOYEE && user.getRole() != Role.CLIENT && user.getRole() != Role.TEAM_MEMBER) {
                throw ApiException.forbidden(
                        "Google Sign-In is only available for Employee and Client accounts. Please use email and password.");
            }
            if (!user.isActive()) {
                throw ApiException.forbidden("Account is disabled");
            }
            if (!StringUtils.hasText(user.getAvatarUrl()) && StringUtils.hasText(identity.picture())) {
                user.setAvatarUrl(identity.picture());
            }
        } else {
            Role targetRole = requestedAccountType == null ? Role.EMPLOYEE : requestedAccountType;
            if (targetRole != Role.EMPLOYEE && targetRole != Role.CLIENT) {
                throw ApiException.forbidden(
                        "Google Sign-Up is only available for Employee and Client accounts.");
            }
            user = userRepository.save(User.builder()
                    .email(email)
                    .passwordHash(passwordEncoder.encode(TokenHashUtil.generateSecureToken()))
                    .fullName(name)
                    .avatarUrl(identity.picture())
                    .role(targetRole)
                    .authProvider(AuthProvider.GOOGLE)
                    .providerUserId(sub)
                    .emailVerified(true)
                    .active(true)
                    .lastLoginAt(Instant.now())
                    .build());
        }
        if (maintenanceModeService.isMaintenanceModeEnabled() && user.getRole() != Role.SUPER_ADMIN) {
            throw ApiException.serviceUnavailable(
                    "ProjectFlow is currently undergoing scheduled maintenance. Only Super Admin can sign in right now.");
        }
        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        auditService.log(null, user.getId(), user.getEmail(), "USER_LOGIN_GOOGLE", "USER", user.getId(),
                "Authenticated via verified Google OAuth2 ID token", ip);
        return issueTokens(user, UUID.randomUUID(), userAgent, ip);
    }

    // ---------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------
    private String createVerificationToken(User user, UUID orgId) {
        String raw = TokenHashUtil.generateSecureToken();
        String hash = TokenHashUtil.sha256(raw);
        Instant expires = Instant.now().plus(24, ChronoUnit.HOURS);

        verificationTokenRepository.save(EmailVerificationToken.builder()
                .userId(user.getId())
                .organizationId(orgId)
                .tokenHash(hash)
                .expiresAt(expires)
                .build());

        user.setEmailVerificationTokenHash(hash);
        user.setEmailVerificationExpiresAt(expires);
        userRepository.save(user);
        return raw;
    }

    private EmailVerificationToken requireValidVerificationToken(String rawToken) {
        String hash = TokenHashUtil.sha256(rawToken.trim());
        EmailVerificationToken token = verificationTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> ApiException.badRequest("Invalid verification token"));
        if (token.getUsedAt() != null) {
            throw ApiException.badRequest("Verification token has already been used");
        }
        if (token.getExpiresAt().isBefore(Instant.now())) {
            throw ApiException.badRequest("Verification token has expired");
        }
        return token;
    }

    private OrganizationInvitation requireUsableInvitation(String rawToken, InvitationType expectedType) {
        if (!StringUtils.hasText(rawToken)) {
            throw ApiException.badRequest("Invitation token is required");
        }
        String hash = TokenHashUtil.sha256(rawToken.trim());
        OrganizationInvitation inv = invitationRepository.findByTokenHash(hash)
                .orElseThrow(() -> ApiException.badRequest("Invalid invitation token"));
        if (inv.isRevoked()) {
            throw ApiException.badRequest("Invitation has been revoked");
        }
        if (inv.getAcceptedAt() != null) {
            throw ApiException.badRequest("Invitation has already been used");
        }
        if (inv.getExpiresAt().isBefore(Instant.now())) {
            throw ApiException.badRequest("Invitation has expired");
        }
        if (expectedType != null && inv.getInvitationType() != expectedType) {
            throw ApiException.badRequest("Invitation type mismatch");
        }
        return inv;
    }

    private OrgRole toOrgRole(Role role) {
        return switch (role) {
            case ORGANIZATION_ADMIN -> OrgRole.ORGANIZATION_ADMIN;
            case CEO -> OrgRole.CEO;
            case PROJECT_MANAGER -> OrgRole.PROJECT_MANAGER;
            case MARKETING_MANAGER -> OrgRole.MARKETING_MANAGER;
            case EMPLOYEE -> OrgRole.EMPLOYEE;
            case TEAM_MEMBER -> OrgRole.TEAM_MEMBER;
            default -> throw ApiException.badRequest("Role is not valid for organization membership: " + role);
        };
    }

    private AuthResponse issueTokens(User user, UUID familyId, String userAgent, String ip) {
        CustomUserDetails details = new CustomUserDetails(user);
        String accessToken = jwtTokenProvider.generateAccessToken(details);
        String rawRefreshToken = TokenHashUtil.generateSecureToken();

        refreshTokenRepository.save(RefreshToken.builder()
                .userId(user.getId())
                .tokenHash(TokenHashUtil.sha256(rawRefreshToken))
                .familyId(familyId)
                .expiresAt(Instant.now().plusMillis(appProperties.getJwt().getRefreshTokenExpirationMs()))
                .userAgent(userAgent != null && userAgent.length() > 500 ? userAgent.substring(0, 500) : userAgent)
                .ipAddress(ip)
                .build());

        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(rawRefreshToken)
                .tokenType("Bearer")
                .expiresInMs(jwtTokenProvider.getAccessTokenExpirationMs())
                .user(UserResponse.from(user))
                .build();
    }

    private ClientAccessResponse toClientAccessResponse(ClientOrganizationAccess a, Organization org, User client) {
        return ClientAccessResponse.builder()
                .id(a.getId())
                .organizationId(a.getOrganizationId())
                .organizationName(org.getName())
                .clientUserId(a.getClientUserId())
                .clientFullName(client != null ? client.getFullName() : "Unknown")
                .clientEmail(client != null ? client.getEmail() : "")
                .companyName(client != null ? client.getCompanyName() : null)
                .status(a.getStatus())
                .requestNote(a.getRequestNote())
                .approvedAt(a.getApprovedAt())
                .createdAt(a.getCreatedAt())
                .build();
    }

    private String generateUniqueSlug(String name) {
        String base = name.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (base.isBlank()) base = "org";
        String candidate = base;
        int suffix = 1;
        while (organizationRepository.existsBySlug(candidate)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }

    private String trimOrNull(String v) {
        return StringUtils.hasText(v) ? v.trim() : null;
    }

    private String trimOrNullLower(String v) {
        return StringUtils.hasText(v) ? v.trim().toLowerCase() : null;
    }

    static String formatRoleLabel(Role role) {
        if (role == null) return "Employee";
        return switch (role) {
            case PROJECT_MANAGER -> "Project Manager";
            case MARKETING_MANAGER -> "Client / Marketing Manager";
            case ORGANIZATION_ADMIN -> "Organization Admin";
            case CEO -> "CEO";
            case TEAM_MEMBER -> "Team Member";
            case CLIENT -> "Client";
            case SUPER_ADMIN -> "Super Admin";
            case EMPLOYEE -> "Employee";
        };
    }
}
