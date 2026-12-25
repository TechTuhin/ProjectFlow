package com.projectflow;

import com.projectflow.audit.AuditService;
import com.projectflow.auth.AuthDtos.RefreshTokenRequest;
import com.projectflow.auth.AuthDtos.RegisterRequest;
import com.projectflow.auth.AuthService;
import com.projectflow.auth.EmailVerificationTokenRepository;
import com.projectflow.auth.PasswordResetTokenRepository;
import com.projectflow.auth.RefreshToken;
import com.projectflow.auth.RefreshTokenRepository;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.organization.Organization;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.organization.OrganizationRepository;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock UserRepository userRepository;
    @Mock RefreshTokenRepository refreshTokenRepository;
    @Mock EmailVerificationTokenRepository verificationTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock OrganizationRepository organizationRepository;
    @Mock OrganizationMemberRepository organizationMemberRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock AuthenticationManager authenticationManager;
    @Mock JwtTokenProvider jwtTokenProvider;
    @Mock EmailService emailService;
    @Mock AuditService auditService;
    @Mock AppProperties appProperties;

    @InjectMocks AuthService authService;

    @Test
    void registerCreatesOrgAndReturnsTokens() {
        AppProperties.Jwt jwtProps = new AppProperties.Jwt();
        jwtProps.setRefreshTokenExpirationMs(600_000L);
        when(appProperties.getJwt()).thenReturn(jwtProps);
        when(appProperties.getFrontendUrl()).thenReturn("http://localhost:5173");
        when(userRepository.existsByEmailIgnoreCase("jane@acme.io")).thenReturn(false);
        when(passwordEncoder.encode("Password123!")).thenReturn("bcrypt-hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });
        when(organizationRepository.existsBySlug("acme-eng")).thenReturn(false);
        when(organizationRepository.save(any(Organization.class))).thenAnswer(inv -> {
            Organization o = inv.getArgument(0);
            o.setId(UUID.randomUUID());
            return o;
        });
        when(jwtTokenProvider.generateAccessToken(any())).thenReturn("jwt-access-token");
        when(jwtTokenProvider.getAccessTokenExpirationMs()).thenReturn(900_000L);

        RegisterRequest req = new RegisterRequest();
        req.setFullName("Jane Doe");
        req.setEmail("jane@acme.io");
        req.setPassword("Password123!");
        req.setOrganizationName("Acme Eng");

        var response = authService.register(req, "JUnit", "127.0.0.1");

        assertThat(response.getAccessToken()).isEqualTo("jwt-access-token");
        assertThat(response.getUser().getRole()).isEqualTo(Role.ORGANIZATION_ADMIN);
        verify(organizationMemberRepository).save(any());
        verify(emailService).sendWelcomeEmail("jane@acme.io", "Jane Doe");
        verify(emailService).sendVerificationEmail(eq("jane@acme.io"), eq("Jane Doe"), anyString());
    }

    @Test
    void registerRejectsDuplicateEmail() {
        when(userRepository.existsByEmailIgnoreCase("dup@acme.io")).thenReturn(true);
        RegisterRequest req = new RegisterRequest();
        req.setFullName("Dup");
        req.setEmail("dup@acme.io");
        req.setPassword("Password123!");

        assertThatThrownBy(() -> authService.register(req, "JUnit", "127.0.0.1"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void refreshRevokesFamilyWhenRevokedTokenIsReused() {
        String raw = "reused-refresh-token";
        UUID familyId = UUID.randomUUID();
        RefreshToken rt = RefreshToken.builder()
                .userId(UUID.randomUUID())
                .tokenHash(TokenHashUtil.sha256(raw))
                .familyId(familyId)
                .revoked(true)
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(refreshTokenRepository.findByTokenHash(TokenHashUtil.sha256(raw))).thenReturn(Optional.of(rt));

        RefreshTokenRequest req = new RefreshTokenRequest();
        req.setRefreshToken(raw);

        assertThatThrownBy(() -> authService.refresh(req, "JUnit", "127.0.0.1"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("revoked");

        verify(refreshTokenRepository).revokeFamily(eq(familyId), any(Instant.class));
    }
}
