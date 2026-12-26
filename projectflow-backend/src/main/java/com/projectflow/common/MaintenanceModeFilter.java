package com.projectflow.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.Role;
import com.projectflow.security.CustomUserDetails;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class MaintenanceModeFilter extends OncePerRequestFilter {

    private static final Set<String> ALWAYS_ALLOWED_PREFIXES = Set.of(
            "/system/status",
            "/actuator/health",
            "/auth/login",
            "/auth/refresh",
            "/auth/logout",
            "/auth/google/config",
            "/v3/api-docs",
            "/swagger-ui"
    );

    private final MaintenanceModeService maintenanceModeService;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = resolvePath(request);
        if (isAlwaysAllowed(path) || isCurrentUserSuperAdmin()) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!maintenanceModeService.isMaintenanceModeEnabled()) {
            filterChain.doFilter(request, response);
            return;
        }

        response.setStatus(HttpStatus.SERVICE_UNAVAILABLE.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(
                response.getWriter(),
                ApiResponse.builder()
                        .success(false)
                        .message("ProjectFlow is currently undergoing scheduled maintenance. Please try again shortly.")
                        .data(maintenanceModeService.maintenancePayload())
                        .build()
        );
    }

    private String resolvePath(HttpServletRequest request) {
        String servletPath = request.getServletPath();
        if (servletPath != null && !servletPath.isEmpty()) {
            return servletPath;
        }
        String uri = request.getRequestURI();
        String ctx = request.getContextPath();
        if (ctx != null && !ctx.isEmpty() && uri.startsWith(ctx)) {
            return uri.substring(ctx.length());
        }
        return uri;
    }

    private boolean isAlwaysAllowed(String path) {
        if (path == null) return false;
        for (String prefix : ALWAYS_ALLOWED_PREFIXES) {
            if (path.equals(prefix) || path.startsWith(prefix + "/") || path.startsWith(prefix + ".")) {
                return true;
            }
        }
        return false;
    }

    private boolean isCurrentUserSuperAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return false;
        if (auth.getPrincipal() instanceof CustomUserDetails details) {
            return details.getRole() == Role.SUPER_ADMIN;
        }
        return auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
    }
}
