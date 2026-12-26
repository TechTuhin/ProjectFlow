package com.projectflow.profile;

import com.projectflow.common.ApiResponse;
import com.projectflow.profile.ProfileDtos.*;
import com.projectflow.profile.ProfileService.DownloadedPhoto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/profile")
@RequiredArgsConstructor
@Tag(name = "Profile & Account Settings",
        description = "Reusable Profile & Account Settings API for CEO, Project Manager, Employee, and Client only (Super Admin & Org Admin excluded)")
public class ProfileController {

    private static final String REFRESH_COOKIE_NAME = "pf_refresh_token";
    private final ProfileService profileService;

    @GetMapping
    @Operation(summary = "Get current user's complete profile & role-specific details")
    public ApiResponse<ProfileResponse> getProfile(
            @RequestParam(required = false) UUID organizationId) {
        return ApiResponse.ok(profileService.getProfile(organizationId));
    }

    @PatchMapping
    @Operation(summary = "Update permitted profile fields for current user")
    public ApiResponse<ProfileResponse> updateProfile(
            @Valid @RequestBody UpdateAccountProfileRequest request,
            @RequestParam(required = false) UUID organizationId,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok("Profile updated successfully",
                profileService.updateProfile(request, organizationId, clientIp(httpRequest)));
    }

    @PostMapping(value = "/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload profile photo (stored in AWS S3 when configured, or local storage in dev)")
    public ApiResponse<PhotoUploadResponse> uploadPhoto(
            @RequestParam("file") MultipartFile file,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok("Profile photo uploaded", profileService.uploadPhoto(file, clientIp(httpRequest)));
    }

    @GetMapping("/photo")
    @Operation(summary = "Stream authenticated user's profile photo securely")
    public ResponseEntity<Resource> getOwnPhoto() {
        DownloadedPhoto photo = profileService.getOwnPhoto();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.contentType()))
                .cacheControl(CacheControl.maxAge(5, TimeUnit.MINUTES).cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .body(photo.resource());
    }

    @DeleteMapping("/photo")
    @Operation(summary = "Remove authenticated user's uploaded profile photo")
    public ApiResponse<Void> deletePhoto(HttpServletRequest httpRequest) {
        profileService.deletePhoto(clientIp(httpRequest));
        return ApiResponse.message("Profile photo removed");
    }

    @PutMapping("/password")
    @Operation(summary = "Change current user's password with optional sign-out of other devices")
    public ApiResponse<Void> changePassword(
            @Valid @RequestBody ProfileChangePasswordRequest request,
            HttpServletRequest httpRequest) {
        profileService.changePassword(request, extractRefreshToken(httpRequest), clientIp(httpRequest));
        return ApiResponse.message("Password changed successfully");
    }

    @PostMapping("/resend-verification")
    @Operation(summary = "Resend email verification link for current unverified account")
    public ApiResponse<Void> resendVerification() {
        profileService.resendVerificationEmail();
        return ApiResponse.message("Verification email sent. Please check your inbox.");
    }

    @GetMapping("/sessions")
    @Operation(summary = "List active JWT refresh-token sessions for the current user")
    public ApiResponse<List<ActiveSessionResponse>> activeSessions(HttpServletRequest httpRequest) {
        return ApiResponse.ok(profileService.listActiveSessions(extractRefreshToken(httpRequest)));
    }

    @DeleteMapping("/sessions/{sessionId}")
    @Operation(summary = "Revoke a specific active session belonging to the current user")
    public ApiResponse<Void> revokeSession(@PathVariable UUID sessionId, HttpServletRequest httpRequest) {
        profileService.revokeSession(sessionId, clientIp(httpRequest));
        return ApiResponse.message("Session revoked successfully");
    }

    @PostMapping("/sessions/revoke-others")
    @Operation(summary = "Revoke all active sessions except the current session")
    public ApiResponse<Map<String, Object>> revokeOtherSessions(
            @RequestBody(required = false) RevokeOtherSessionsRequest request,
            HttpServletRequest httpRequest) {
        String raw = (request != null && StringUtils.hasText(request.getCurrentRefreshToken()))
                ? request.getCurrentRefreshToken()
                : extractRefreshToken(httpRequest);
        int count = profileService.revokeOtherSessions(raw, clientIp(httpRequest));
        return ApiResponse.ok("Other sessions signed out", Map.of("revokedTokens", count));
    }

    @GetMapping("/login-history")
    @Operation(summary = "Get recent login and account security history for the current user")
    public ApiResponse<List<LoginHistoryItem>> loginHistory() {
        return ApiResponse.ok(profileService.getLoginHistory());
    }

    private String extractRefreshToken(HttpServletRequest request) {
        String header = request.getHeader("X-Refresh-Token");
        if (StringUtils.hasText(header)) return header.trim();
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        return Arrays.stream(cookies)
                .filter(c -> REFRESH_COOKIE_NAME.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
