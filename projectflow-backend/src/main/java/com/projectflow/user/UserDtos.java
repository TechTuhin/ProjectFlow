package com.projectflow.user;

import com.projectflow.common.Enums.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

public final class UserDtos {

    private UserDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserResponse {
        private UUID id;
        private String email;
        private String fullName;
        private Role role;
        private String jobTitle;
        private String avatarUrl;
        private String themePreference;
        private boolean active;
        private boolean emailVerified;
        private Instant lastLoginAt;
        private Instant createdAt;

        public static UserResponse from(User user) {
            return UserResponse.builder()
                    .id(user.getId())
                    .email(user.getEmail())
                    .fullName(user.getFullName())
                    .role(user.getRole())
                    .jobTitle(user.getJobTitle())
                    .avatarUrl(user.getAvatarUrl())
                    .themePreference(user.getThemePreference())
                    .active(user.isActive())
                    .emailVerified(user.isEmailVerified())
                    .lastLoginAt(user.getLastLoginAt())
                    .createdAt(user.getCreatedAt())
                    .build();
        }
    }

    @Data
    public static class UpdateProfileRequest {
        @NotBlank(message = "Full name is required")
        @Size(max = 150)
        private String fullName;

        @Size(max = 120)
        private String jobTitle;

        @Size(max = 512)
        private String avatarUrl;

        @Pattern(regexp = "^(light|dark)$", message = "Theme must be light or dark")
        private String themePreference;
    }

    @Data
    public static class ChangePasswordRequest {
        @NotBlank(message = "Current password is required")
        private String currentPassword;

        @NotBlank(message = "New password is required")
        @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters")
        private String newPassword;
    }
}
