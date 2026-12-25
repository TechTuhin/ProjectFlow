package com.projectflow.auth;

import com.projectflow.common.Enums.*;
import com.projectflow.user.UserDtos.UserResponse;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

public final class RegistrationDtos {

    private RegistrationDtos() {}

    @Data
    public static class RegisterOrganizationRequest {
        // Organization fields
        @NotBlank(message = "Organization name is required")
        @Size(max = 160)
        private String organizationName;

        @NotBlank(message = "Organization type is required")
        @Size(max = 80)
        private String organizationType;

        @NotBlank(message = "Official business email is required")
        @Email(message = "Must be a valid business email")
        private String officialEmail;

        @NotBlank(message = "Contact phone number is required")
        @Size(max = 40)
        private String phoneNumber;

        @NotBlank(message = "Country is required")
        @Size(max = 100)
        private String country;

        @NotBlank(message = "State is required")
        @Size(max = 100)
        private String state;

        @NotBlank(message = "City is required")
        @Size(max = 100)
        private String city;

        @NotBlank(message = "Business address is required")
        @Size(max = 1000)
        private String businessAddress;

        @Size(max = 512)
        private String website;

        @Size(max = 512)
        private String logoUrl;

        // Initial Organization Admin details
        @NotBlank(message = "Admin full name is required")
        @Size(max = 150)
        private String adminFullName;

        @NotBlank(message = "Admin work email is required")
        @Email(message = "Must be a valid work email")
        private String adminEmail;

        @NotBlank(message = "Password is required")
        @Size(min = 12, max = 128, message = "Password must be at least 12 characters")
        private String password;

        @NotBlank(message = "Confirm password is required")
        private String confirmPassword;
    }

    @Data
    public static class VerifyTokenRequest {
        @NotBlank(message = "Verification token is required")
        private String token;
    }

    @Data
    public static class CreateInvitationRequest {
        @Email(message = "Must be a valid email address")
        private String email;

        @NotNull(message = "Invited role is required")
        private Role invitedRole;

        @NotNull(message = "Invitation type is required")
        private InvitationType invitationType;

        @Size(max = 120)
        private String department;

        @Size(max = 120)
        private String jobDesignation;

        private Long expiresInHours;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvitationCreatedResponse {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private String email;
        private Role invitedRole;
        private InvitationType invitationType;
        private String invitationCode;
        private String invitationLink;
        private boolean emailSent;
        private Instant expiresAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvitationResponse {
        private UUID id;
        private UUID organizationId;
        private String email;
        private Role invitedRole;
        private InvitationType invitationType;
        private String department;
        private String jobDesignation;
        private boolean revoked;
        private Instant acceptedAt;
        private Instant expiresAt;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvitationPreviewResponse {
        private String organizationName;
        private String email;
        private Role invitedRole;
        private InvitationType invitationType;
        private String department;
        private String jobDesignation;
        private Instant expiresAt;
    }

    @Data
    public static class RegisterUserRequest {
        @NotBlank(message = "Full name is required")
        @Size(max = 150)
        private String fullName;

        @NotBlank(message = "Work email is required")
        @Email(message = "Must be a valid work email")
        private String email;

        /** Optional: when provided, joins the inviting organization with the invitation's role. */
        private String invitationToken;

        @Size(max = 120)
        private String department;

        @Size(max = 120)
        private String jobDesignation;

        @NotBlank(message = "Password is required")
        @Size(min = 12, max = 128, message = "Password must be at least 12 characters")
        private String password;

        @NotBlank(message = "Confirm password is required")
        private String confirmPassword;
    }

    @Data
    public static class AcceptInvitationRequest {
        @NotBlank(message = "Invitation token is required")
        private String invitationToken;
    }

    @Data
    public static class RegisterClientRequest {
        @NotBlank(message = "Full name is required")
        @Size(max = 150)
        private String fullName;

        @Size(max = 160)
        private String companyName;

        @NotBlank(message = "Email address is required")
        @Email(message = "Must be a valid email address")
        private String email;

        @Size(max = 40)
        private String phoneNumber;

        @NotBlank(message = "Country is required")
        @Size(max = 100)
        private String country;

        private String invitationToken;

        @NotBlank(message = "Password is required")
        @Size(min = 12, max = 128, message = "Password must be at least 12 characters")
        private String password;

        @NotBlank(message = "Confirm password is required")
        private String confirmPassword;
    }

    @Data
    public static class ClientAccessRequest {
        private UUID organizationId;
        private String organizationSlug;
        @Size(max = 1000)
        private String note;
    }

    @Data
    public static class ReviewClientAccessRequest {
        @NotNull(message = "Status is required")
        private ClientAccessStatus status;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientAccessResponse {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private UUID clientUserId;
        private String clientFullName;
        private String clientEmail;
        private String companyName;
        private ClientAccessStatus status;
        private String requestNote;
        private Instant approvedAt;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RegistrationResult {
        private String message;
        private boolean emailVerificationRequired;
        private UUID organizationId;
        private String organizationName;
        private OrgVerificationStatus organizationStatus;
        private ClientAccessStatus clientAccessStatus;
        private UserResponse user;
        private AuthDtos.AuthResponse auth;
    }

    @Data
    public static class GoogleAuthRequest {
        @NotBlank(message = "Google ID token is required")
        private String idToken;

        /** Optional for new sign-ups: only EMPLOYEE or CLIENT is permitted. */
        private Role accountType;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class GoogleConfigResponse {
        private boolean enabled;
        private String clientId;
    }
}
