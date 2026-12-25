package com.projectflow.security;

import com.projectflow.common.Enums.Role;
import com.projectflow.exception.ApiException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.UUID;

public final class SecurityUtils {

    private SecurityUtils() {}

    public static CustomUserDetails currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails details)) {
            throw ApiException.unauthorized("Authentication required");
        }
        return details;
    }

    public static UUID currentUserId() {
        return currentUser().getId();
    }

    public static boolean isSuperAdmin() {
        return currentUser().getRole() == Role.SUPER_ADMIN;
    }
}
