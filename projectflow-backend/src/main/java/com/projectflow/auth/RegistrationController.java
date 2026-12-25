package com.projectflow.auth;

import com.projectflow.auth.AuthDtos.AuthResponse;
import com.projectflow.auth.RegistrationDtos.*;
import com.projectflow.common.ApiResponse;
import com.projectflow.config.AppProperties;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Registration & Invitations", description = "Three independent registration systems (Organization, User, Client) plus invitations and client access approval")
public class RegistrationController {

    private final RegistrationService registrationService;
    private final AppProperties appProperties;

    // --- Organization Registration ---
    @PostMapping("/auth/register/organization")
    @Operation(summary = "Register a new organization and initial ORGANIZATION_ADMIN account")
    public ResponseEntity<ApiResponse<RegistrationResult>> registerOrganization(
            @Valid @RequestBody RegisterOrganizationRequest request,
            HttpServletRequest httpRequest) {
        RegistrationResult result = registrationService.registerOrganization(
                request, httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(result.getMessage(), result));
    }

    @PostMapping("/auth/organization/verify-email")
    @Operation(summary = "Verify organization admin email and activate the organization workspace")
    public ApiResponse<RegistrationResult> verifyOrganizationEmail(
            @Valid @RequestBody VerifyTokenRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        RegistrationResult result = registrationService.verifyOrganizationEmail(
                request.getToken(), httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        if (result.getAuth() != null) {
            attachRefreshCookie(httpResponse, result.getAuth().getRefreshToken());
        }
        return ApiResponse.ok(result.getMessage(), result);
    }

    // --- User Registration & Invitations ---
    @GetMapping("/auth/invitations/preview")
    @Operation(summary = "Validate and preview an invitation token before registration")
    public ApiResponse<InvitationPreviewResponse> previewInvitation(@RequestParam String token) {
        return ApiResponse.ok(registrationService.previewInvitation(token));
    }

    @PostMapping("/auth/register/user")
    @Operation(summary = "Register an employee/user account using a valid organization invitation")
    public ResponseEntity<ApiResponse<RegistrationResult>> registerUser(
            @Valid @RequestBody RegisterUserRequest request,
            HttpServletRequest httpRequest) {
        RegistrationResult result = registrationService.registerUserWithInvitation(request, clientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(result.getMessage(), result));
    }

    @PostMapping("/auth/user/accept-invitation")
    @Operation(summary = "Accept an invitation for an already-authenticated user")
    public ApiResponse<RegistrationResult> acceptInvitation(
            @Valid @RequestBody AcceptInvitationRequest request,
            HttpServletRequest httpRequest) {
        RegistrationResult result = registrationService.acceptInvitationForAuthenticatedUser(request, clientIp(httpRequest));
        return ApiResponse.ok(result.getMessage(), result);
    }

    // --- Client Registration & Access Requests ---
    @PostMapping("/auth/register/client")
    @Operation(summary = "Register an external CLIENT account (optionally with a client invitation)")
    public ResponseEntity<ApiResponse<RegistrationResult>> registerClient(
            @Valid @RequestBody RegisterClientRequest request,
            HttpServletRequest httpRequest) {
        RegistrationResult result = registrationService.registerClient(request, clientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(result.getMessage(), result));
    }

    @PostMapping("/auth/client/request-organization-access")
    @Operation(summary = "Authenticated CLIENT requests connection approval from an organization")
    public ResponseEntity<ApiResponse<ClientAccessResponse>> requestOrgAccess(
            @Valid @RequestBody ClientAccessRequest request,
            HttpServletRequest httpRequest) {
        ClientAccessResponse resp = registrationService.requestOrganizationAccess(request, clientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Organization access request submitted", resp));
    }

    // --- Optional Google OAuth2 ---
    @GetMapping("/auth/google/config")
    @Operation(summary = "Return public Google OAuth2 sign-in configuration")
    public ApiResponse<GoogleConfigResponse> googleConfig() {
        return ApiResponse.ok(registrationService.getGoogleConfig());
    }

    @PostMapping("/auth/google")
    @Operation(summary = "Authenticate with a verified Google identity token")
    public ApiResponse<AuthResponse> googleAuth(
            @Valid @RequestBody GoogleAuthRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        AuthResponse auth = registrationService.authenticateWithGoogle(
                request.getIdToken(), request.getAccountType(), httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        attachRefreshCookie(httpResponse, auth.getRefreshToken());
        return ApiResponse.ok("Signed in with Google", auth);
    }

    // --- Admin Invitation & Client Access Management ---
    @PostMapping("/organizations/{orgId}/invitations")
    @Operation(summary = "Create a single-use expiring organization invitation (USER or CLIENT)")
    public ResponseEntity<ApiResponse<InvitationCreatedResponse>> createInvitation(
            @PathVariable UUID orgId,
            @Valid @RequestBody CreateInvitationRequest request,
            HttpServletRequest httpRequest) {
        InvitationCreatedResponse created = registrationService.createInvitation(orgId, request, clientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Invitation created", created));
    }

    @GetMapping("/organizations/{orgId}/invitations")
    @Operation(summary = "List invitations for an organization")
    public ApiResponse<List<InvitationResponse>> listInvitations(@PathVariable UUID orgId) {
        return ApiResponse.ok(registrationService.listInvitations(orgId));
    }

    @DeleteMapping("/organizations/{orgId}/invitations/{invitationId}")
    @Operation(summary = "Revoke an active organization invitation")
    public ApiResponse<Void> revokeInvitation(
            @PathVariable UUID orgId,
            @PathVariable UUID invitationId,
            HttpServletRequest httpRequest) {
        registrationService.revokeInvitation(orgId, invitationId, clientIp(httpRequest));
        return ApiResponse.message("Invitation revoked");
    }

    @GetMapping("/organizations/{orgId}/clients")
    @Operation(summary = "List client access requests and approved clients")
    public ApiResponse<List<ClientAccessResponse>> listClients(@PathVariable UUID orgId) {
        return ApiResponse.ok(registrationService.listClientAccess(orgId));
    }

    @PatchMapping("/organizations/{orgId}/clients/{accessId}")
    @Operation(summary = "Approve, reject, or revoke client organization access")
    public ApiResponse<ClientAccessResponse> reviewClient(
            @PathVariable UUID orgId,
            @PathVariable UUID accessId,
            @Valid @RequestBody ReviewClientAccessRequest request,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok("Client access updated",
                registrationService.reviewClientAccess(orgId, accessId, request.getStatus(), clientIp(httpRequest)));
    }

    private void attachRefreshCookie(HttpServletResponse response, String refreshToken) {
        if (refreshToken == null) return;
        ResponseCookie cookie = ResponseCookie.from("pf_refresh_token", refreshToken)
                .httpOnly(true)
                .secure(appProperties.getAuth().isCookieSecure())
                .sameSite(appProperties.getAuth().getCookieSameSite())
                .path("/api/v1/auth")
                .maxAge(Duration.ofMillis(appProperties.getJwt().getRefreshTokenExpirationMs()))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
