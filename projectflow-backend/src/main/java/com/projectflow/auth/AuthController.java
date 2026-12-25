package com.projectflow.auth;

import com.projectflow.auth.AuthDtos.*;
import com.projectflow.common.ApiResponse;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Register, login, refresh token rotation, logout, verification, password reset")
public class AuthController {

    private static final String REFRESH_COOKIE_NAME = "pf_refresh_token";

    private final AuthService authService;
    private final AppProperties appProperties;

    @PostMapping("/register")
    @Operation(summary = "Register a new user (and optionally create an organization)")
    public ResponseEntity<ApiResponse<AuthResponse>> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        AuthResponse response = authService.register(request, httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        attachRefreshCookie(httpResponse, response.getRefreshToken());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok("Account created", response));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate and receive JWT access + refresh tokens")
    public ApiResponse<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        AuthResponse response = authService.login(request, httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        attachRefreshCookie(httpResponse, response.getRefreshToken());
        return ApiResponse.ok("Signed in", response);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and issue new access token")
    public ApiResponse<AuthResponse> refresh(
            @RequestBody(required = false) RefreshTokenRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        String token = (request != null && StringUtils.hasText(request.getRefreshToken()))
                ? request.getRefreshToken()
                : extractRefreshCookie(httpRequest);
        if (!StringUtils.hasText(token)) {
            throw ApiException.unauthorized("Refresh token is required");
        }
        RefreshTokenRequest effective = new RefreshTokenRequest();
        effective.setRefreshToken(token);
        AuthResponse response = authService.refresh(effective, httpRequest.getHeader("User-Agent"), clientIp(httpRequest));
        attachRefreshCookie(httpResponse, response.getRefreshToken());
        return ApiResponse.ok("Token refreshed", response);
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke refresh token session")
    public ApiResponse<Void> logout(
            @RequestBody(required = false) RefreshTokenRequest request,
            @AuthenticationPrincipal CustomUserDetails user,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        UUID userId = user != null ? user.getId() : null;
        RefreshTokenRequest effective = request;
        if (effective == null || !StringUtils.hasText(effective.getRefreshToken())) {
            String cookieToken = extractRefreshCookie(httpRequest);
            if (StringUtils.hasText(cookieToken)) {
                effective = new RefreshTokenRequest();
                effective.setRefreshToken(cookieToken);
            }
        }
        authService.logout(effective, userId, clientIp(httpRequest));
        clearRefreshCookie(httpResponse);
        return ApiResponse.message("Signed out successfully");
    }

    @GetMapping("/verify-email")
    @Operation(summary = "Verify user email using token")
    public ApiResponse<Void> verifyEmail(@RequestParam String token) {
        authService.verifyEmail(token);
        return ApiResponse.message("Email verified successfully");
    }

    @PostMapping("/resend-verification")
    @Operation(summary = "Resend email verification link")
    public ApiResponse<Void> resendVerification(@Valid @RequestBody EmailRequest request) {
        authService.resendVerification(request.getEmail());
        return ApiResponse.message("If an unverified account exists for that email, a verification link has been sent");
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Request password reset link")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody EmailRequest request) {
        authService.forgotPassword(request.getEmail());
        return ApiResponse.message("If an account exists for that email, a password reset link has been sent");
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Reset password using token")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ApiResponse.message("Password reset successfully");
    }

    private void attachRefreshCookie(HttpServletResponse response, String refreshToken) {
        if (!StringUtils.hasText(refreshToken)) return;
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, refreshToken)
                .httpOnly(true)
                .secure(appProperties.getAuth().isCookieSecure())
                .sameSite(appProperties.getAuth().getCookieSameSite())
                .path("/api/v1/auth")
                .maxAge(Duration.ofMillis(appProperties.getJwt().getRefreshTokenExpirationMs()))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private void clearRefreshCookie(HttpServletResponse response) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(appProperties.getAuth().isCookieSecure())
                .sameSite(appProperties.getAuth().getCookieSameSite())
                .path("/api/v1/auth")
                .maxAge(0)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private String extractRefreshCookie(HttpServletRequest request) {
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
