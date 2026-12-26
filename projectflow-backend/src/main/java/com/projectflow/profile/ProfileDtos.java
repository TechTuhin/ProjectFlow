package com.projectflow.profile;

import com.projectflow.common.Enums.AuthProvider;
import com.projectflow.common.Enums.OrgVerificationStatus;
import com.projectflow.common.Enums.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ProfileDtos {

    private ProfileDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProfileOrganizationDetails {
        private UUID id;
        private String name;
        private String organizationType;
        private OrgVerificationStatus verificationStatus;
        private String officialEmail;
        private String phoneNumber;
        private String website;
        private String city;
        private String state;
        private String country;
        private String businessAddress;
        private String myRole;
        private long memberCount;
        private long projectCount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ConnectedOrgItem {
        private UUID organizationId;
        private String organizationName;
        private String status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProfileResponse {
        private UUID id;
        private String fullName;
        private String username;
        private String email;
        private String phoneNumber;
        private String designation;
        private String department;
        private String companyName;
        private String country;
        private String address;
        private String bio;
        private String avatarUrl;
        private boolean hasStoredPhoto;
        private String avatarStorageProvider;
        private String storageProvider;
        private String themePreference;
        private Role role;
        private AuthProvider authProvider;
        private boolean active;
        private boolean emailVerified;
        private Instant lastLoginAt;
        private Instant createdAt;
        private ProfileOrganizationDetails organizationDetails; // Null for CLIENT
        private Map<String, Object> roleSummary;
        private List<ConnectedOrgItem> connectedOrganizations; // Populated for CLIENT only
    }

    @Data
    public static class UpdateAccountProfileRequest {
        @NotBlank(message = "Full name is required")
        @Size(max = 150, message = "Full name must not exceed 150 characters")
        private String fullName;

        @Size(max = 60, message = "Username must not exceed 60 characters")
        @Pattern(regexp = "^$|^[a-zA-Z0-9._-]{3,60}$",
                message = "Username must be 3-60 characters and contain only letters, numbers, dots, underscores, or hyphens")
        private String username;

        @Size(max = 40, message = "Phone number must not exceed 40 characters")
        private String phoneNumber;

        @Size(max = 120, message = "Designation must not exceed 120 characters")
        private String designation;

        @Size(max = 120, message = "Department must not exceed 120 characters")
        private String department;

        @Size(max = 160, message = "Company name must not exceed 160 characters")
        private String companyName;

        @Size(max = 100, message = "Country must not exceed 100 characters")
        private String country;

        @Size(max = 500, message = "Address must not exceed 500 characters")
        private String address;

        @Size(max = 1000, message = "Bio must not exceed 1000 characters")
        private String bio;

        @Pattern(regexp = "^(light|dark)$", message = "Theme must be light or dark")
        private String themePreference;
    }

    @Data
    public static class ProfileChangePasswordRequest {
        @NotBlank(message = "Current password is required")
        private String currentPassword;

        @NotBlank(message = "New password is required")
        @Size(min = 8, max = 128, message = "New password must be between 8 and 128 characters")
        private String newPassword;

        private boolean revokeOtherSessions = true;
        private String currentRefreshToken;
    }

    @Data
    public static class RevokeOtherSessionsRequest {
        private String currentRefreshToken;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActiveSessionResponse {
        private UUID sessionId; // refresh token familyId
        private String deviceLabel;
        private String userAgent;
        private String ipAddress;
        private Instant createdAt;
        private Instant expiresAt;
        private boolean current;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoginHistoryItem {
        private UUID id;
        private String action;
        private String status;
        private String details;
        private String ipAddress;
        private Instant timestamp;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PhotoUploadResponse {
        private String avatarUrl;
        private String storageProvider;
        private boolean hasStoredPhoto;
    }
}
