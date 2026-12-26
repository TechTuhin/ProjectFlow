package com.projectflow.auth;

import com.projectflow.audit.AuditService;
import com.projectflow.auth.AuthDtos.*;
import com.projectflow.common.Enums.OrgRole;
import com.projectflow.common.Enums.OrgVerificationStatus;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.MaintenanceModeService;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.organization.Organization;
import com.projectflow.organization.OrganizationMember;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.organization.OrganizationRepository;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import com.projectflow.user.UserDtos.UserResponse;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final EmailVerificationTokenRepository verificationTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository organizationMemberRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final EmailService emailService;
    private final AuditService auditService;
    private final AppProperties appProperties;
    private final MaintenanceModeService maintenanceModeService;

    @Transactional
    public AuthResponse register(RegisterRequest request, String userAgent, String ipAddress) {
        PasswordPolicyValidator.validate(request.getPassword(), null);
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("An account with this email already exists");
        }

        boolean createOrg = StringUtils.hasText(request.getOrganizationName());
        String rawVerificationToken = TokenHashUtil.generateSecureToken();

        User user = User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .role(createOrg ? Role.ORGANIZATION_ADMIN : Role.TEAM_MEMBER)
                .active(true)
                .emailVerified(false)
                .emailVerificationTokenHash(TokenHashUtil.sha256(rawVerificationToken))
                .emailVerificationExpiresAt(Instant.now().plus(24, ChronoUnit.HOURS))
                .lastLoginAt(Instant.now())
                .build();
        user = userRepository.save(user);

        UUID orgId = null;
        if (createOrg) {
            String orgName = request.getOrganizationName().trim();
            String slug = generateUniqueSlug(orgName);
            Organization org = Organization.builder()
                    .name(orgName)
                    .slug(slug)
                    .active(true)
                    .createdBy(user.getId())
                    .build();
            org = organizationRepository.save(org);
            orgId = org.getId();

            OrganizationMember member = OrganizationMember.builder()
                    .organizationId(org.getId())
                    .userId(user.getId())
                    .role(OrgRole.ORGANIZATION_ADMIN)
                    .invitedBy(user.getId())
                    .build();
            organizationMemberRepository.save(member);
        }

        String verifyLink = appProperties.getFrontendUrl() + "/verify-email?token=" + rawVerificationToken;
        emailService.sendWelcomeEmail(user.getEmail(), user.getFullName());
        emailService.sendVerificationEmail(user.getEmail(), user.getFullName(), verifyLink);

        auditService.log(orgId, user.getId(), user.getEmail(),
                "USER_REGISTERED", "USER", user.getId(),
                createOrg ? "Registered with new organization" : "Registered account", ipAddress);

        return issueTokens(user, UUID.randomUUID(), userAgent, ipAddress);
    }

    @Transactional
    public AuthResponse login(LoginRequest request, String userAgent, String ipAddress) {
        String email = request.getEmail().trim().toLowerCase();
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(email, request.getPassword())
        );
        CustomUserDetails principal = (CustomUserDetails) authentication.getPrincipal();
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> ApiException.unauthorized("User not found"));

        if (maintenanceModeService.isMaintenanceModeEnabled() && user.getRole() != Role.SUPER_ADMIN) {
            throw ApiException.serviceUnavailable(
                    "ProjectFlow is currently undergoing scheduled maintenance. Only Super Admin can sign in right now.");
        }

        // Require email confirmation before an ORGANIZATION_ADMIN can sign into a pending organization
        if (appProperties.getAuth().isRequireEmailVerification()
                && user.getRole() == Role.ORGANIZATION_ADMIN
                && !user.isEmailVerified()) {
            boolean hasPendingOrg = organizationMemberRepository.findByUserId(user.getId()).stream()
                    .map(m -> organizationRepository.findById(m.getOrganizationId()).orElse(null))
                    .anyMatch(o -> o != null && o.getVerificationStatus() == OrgVerificationStatus.PENDING_VERIFICATION);
            if (hasPendingOrg) {
                throw ApiException.forbidden(
                        "Please confirm your organization using the verification email sent to your inbox before signing in.");
            }
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        auditService.log(null, user.getId(), user.getEmail(),
                "USER_LOGIN", "USER", user.getId(), "User signed in", ipAddress);

        return issueTokens(user, UUID.randomUUID(), userAgent, ipAddress);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse refresh(RefreshTokenRequest request, String userAgent, String ipAddress) {
        String tokenHash = TokenHashUtil.sha256(request.getRefreshToken());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> ApiException.unauthorized("Invalid refresh token"));

        if (existing.isRevoked()) {
            // Token reuse detected -> revoke entire token family
            log.warn("Refresh token reuse detected for user {} family {}", existing.getUserId(), existing.getFamilyId());
            refreshTokenRepository.revokeFamily(existing.getFamilyId(), Instant.now());
            auditService.log(null, existing.getUserId(), null,
                    "REFRESH_TOKEN_REUSE_DETECTED", "USER", existing.getUserId(),
                    "Revoked refresh token family due to reuse attempt", ipAddress);
            throw ApiException.unauthorized("Refresh token has been revoked. Please sign in again.");
        }

        if (existing.getExpiresAt().isBefore(Instant.now())) {
            existing.setRevoked(true);
            existing.setRevokedAt(Instant.now());
            refreshTokenRepository.save(existing);
            throw ApiException.unauthorized("Refresh token expired. Please sign in again.");
        }

        User user = userRepository.findById(existing.getUserId())
                .orElseThrow(() -> ApiException.unauthorized("User no longer exists"));
        if (!user.isActive()) {
            refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
            throw ApiException.forbidden("Account is disabled");
        }
        if (maintenanceModeService.isMaintenanceModeEnabled() && user.getRole() != Role.SUPER_ADMIN) {
            throw ApiException.serviceUnavailable(
                    "ProjectFlow is currently undergoing scheduled maintenance. Please try again shortly.");
        }

        AuthResponse response = issueTokens(user, existing.getFamilyId(), userAgent, ipAddress);
        existing.setRevoked(true);
        existing.setRevokedAt(Instant.now());
        existing.setReplacedByTokenHash(TokenHashUtil.sha256(response.getRefreshToken()));
        refreshTokenRepository.save(existing);

        return response;
    }

    @Transactional
    public void logout(RefreshTokenRequest request, UUID currentUserId, String ipAddress) {
        if (request != null && StringUtils.hasText(request.getRefreshToken())) {
            String tokenHash = TokenHashUtil.sha256(request.getRefreshToken());
            refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(rt -> {
                refreshTokenRepository.revokeFamily(rt.getFamilyId(), Instant.now());
            });
        } else if (currentUserId != null) {
            refreshTokenRepository.revokeAllForUser(currentUserId, Instant.now());
        }
        if (currentUserId != null) {
            auditService.log(null, currentUserId, null,
                    "USER_LOGOUT", "USER", currentUserId, "User signed out and revoked refresh token", ipAddress);
        }
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        String hash = TokenHashUtil.sha256(rawToken);
        User user = userRepository.findByEmailVerificationTokenHash(hash)
                .orElseThrow(() -> ApiException.badRequest("Invalid verification token"));
        if (user.getEmailVerificationExpiresAt() != null && user.getEmailVerificationExpiresAt().isBefore(Instant.now())) {
            throw ApiException.badRequest("Verification token has expired");
        }
        user.setEmailVerified(true);
        user.setEmailVerificationTokenHash(null);
        user.setEmailVerificationExpiresAt(null);
        userRepository.save(user);
        verificationTokenRepository.findByTokenHash(hash).ifPresent(vt -> {
            if (vt.getUsedAt() == null) {
                vt.setUsedAt(Instant.now());
                verificationTokenRepository.save(vt);
            }
            if (vt.getOrganizationId() != null) {
                organizationRepository.findById(vt.getOrganizationId()).ifPresent(org -> {
                    if (org.getVerificationStatus() == OrgVerificationStatus.PENDING_VERIFICATION) {
                        org.setVerificationStatus(OrgVerificationStatus.ACTIVE);
                        org.setActive(true);
                        organizationRepository.save(org);
                    }
                });
            }
        });
        auditService.log(null, user.getId(), user.getEmail(),
                "EMAIL_VERIFIED", "USER", user.getId(), "Email verified", null);
    }

    @Transactional
    public void resendVerification(String rawEmail) {
        userRepository.findByEmailIgnoreCase(rawEmail.trim()).ifPresent(user -> {
            if (!user.isEmailVerified()) {
                String token = TokenHashUtil.generateSecureToken();
                String hash = TokenHashUtil.sha256(token);
                Instant expiresAt = Instant.now().plus(24, ChronoUnit.HOURS);
                user.setEmailVerificationTokenHash(hash);
                user.setEmailVerificationExpiresAt(expiresAt);
                userRepository.save(user);

                UUID pendingOrgId = organizationMemberRepository.findByUserId(user.getId()).stream()
                        .map(m -> organizationRepository.findById(m.getOrganizationId()).orElse(null))
                        .filter(o -> o != null && o.getVerificationStatus() == OrgVerificationStatus.PENDING_VERIFICATION)
                        .map(Organization::getId)
                        .findFirst()
                        .orElse(null);

                verificationTokenRepository.save(EmailVerificationToken.builder()
                        .userId(user.getId())
                        .organizationId(pendingOrgId)
                        .tokenHash(hash)
                        .expiresAt(expiresAt)
                        .build());

                String verifyLink = appProperties.getFrontendUrl() + "/verify-email?token=" + token
                        + (pendingOrgId != null ? "&type=organization" : "");
                emailService.sendVerificationEmail(user.getEmail(), user.getFullName(), verifyLink);
            }
        });
    }

    @Transactional
    public void forgotPassword(String rawEmail) {
        userRepository.findByEmailIgnoreCase(rawEmail.trim()).ifPresent(user -> {
            String token = TokenHashUtil.generateSecureToken();
            String tokenHash = TokenHashUtil.sha256(token);
            Instant expiresAt = Instant.now().plus(1, ChronoUnit.HOURS);
            user.setPasswordResetTokenHash(tokenHash);
            user.setPasswordResetExpiresAt(expiresAt);
            userRepository.save(user);
            passwordResetTokenRepository.save(PasswordResetToken.builder()
                    .userId(user.getId())
                    .tokenHash(tokenHash)
                    .expiresAt(expiresAt)
                    .build());
            String resetLink = appProperties.getFrontendUrl() + "/reset-password?token=" + token;
            emailService.sendPasswordResetEmail(user.getEmail(), user.getFullName(), resetLink);
            auditService.log(null, user.getId(), user.getEmail(),
                    "PASSWORD_RESET_REQUESTED", "USER", user.getId(), "Password reset email issued", null);
        });
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        PasswordPolicyValidator.validate(request.getNewPassword(), null);
        String hash = TokenHashUtil.sha256(request.getToken().trim());
        User user = userRepository.findByPasswordResetTokenHash(hash)
                .orElseThrow(() -> ApiException.badRequest("Invalid or expired password reset token"));
        if (user.getPasswordResetExpiresAt() == null || user.getPasswordResetExpiresAt().isBefore(Instant.now())) {
            throw ApiException.badRequest("Password reset token has expired");
        }
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setPasswordResetTokenHash(null);
        user.setPasswordResetExpiresAt(null);
        userRepository.save(user);
        passwordResetTokenRepository.findByTokenHash(hash).ifPresent(prt -> {
            if (prt.getUsedAt() == null) {
                prt.setUsedAt(Instant.now());
                passwordResetTokenRepository.save(prt);
            }
        });
        refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
        auditService.log(null, user.getId(), user.getEmail(),
                "PASSWORD_RESET_COMPLETED", "USER", user.getId(), "Password reset and sessions revoked", null);
    }

    private AuthResponse issueTokens(User user, UUID familyId, String userAgent, String ipAddress) {
        CustomUserDetails details = new CustomUserDetails(user);
        String accessToken = jwtTokenProvider.generateAccessToken(details);
        String rawRefreshToken = TokenHashUtil.generateSecureToken();

        RefreshToken refreshToken = RefreshToken.builder()
                .userId(user.getId())
                .tokenHash(TokenHashUtil.sha256(rawRefreshToken))
                .familyId(familyId)
                .expiresAt(Instant.now().plusMillis(appProperties.getJwt().getRefreshTokenExpirationMs()))
                .userAgent(userAgent != null && userAgent.length() > 500 ? userAgent.substring(0, 500) : userAgent)
                .ipAddress(ipAddress)
                .build();
        refreshTokenRepository.save(refreshToken);

        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(rawRefreshToken)
                .tokenType("Bearer")
                .expiresInMs(jwtTokenProvider.getAccessTokenExpirationMs())
                .user(UserResponse.from(user))
                .build();
    }

    private String generateUniqueSlug(String name) {
        String base = name.toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (base.isBlank()) base = "org";
        String candidate = base;
        int suffix = 1;
        while (organizationRepository.existsBySlug(candidate)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }
}
