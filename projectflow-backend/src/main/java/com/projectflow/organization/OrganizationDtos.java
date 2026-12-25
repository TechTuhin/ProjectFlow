package com.projectflow.organization;

import com.projectflow.common.Enums.OrgRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class OrganizationDtos {

    private OrganizationDtos() {}

    @Data
    public static class CreateOrganizationRequest {
        @NotBlank(message = "Organization name is required")
        @Size(max = 160)
        private String name;

        @Size(max = 1000)
        private String description;

        @Size(max = 512)
        private String logoUrl;
    }

    @Data
    public static class UpdateOrganizationRequest {
        @NotBlank(message = "Organization name is required")
        @Size(max = 160)
        private String name;

        @Size(max = 1000)
        private String description;

        @Size(max = 512)
        private String logoUrl;

        @Size(max = 80)
        private String organizationType;

        @Size(max = 40)
        private String phoneNumber;

        @Size(max = 100)
        private String country;

        @Size(max = 100)
        private String state;

        @Size(max = 100)
        private String city;

        @Size(max = 1000)
        private String businessAddress;

        @Size(max = 512)
        private String website;

        @Size(max = 64)
        private String timezone;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrganizationResponse {
        private UUID id;
        private String name;
        private String slug;
        private String description;
        private String logoUrl;
        private String organizationType;
        private String officialEmail;
        private String phoneNumber;
        private String country;
        private String state;
        private String city;
        private String businessAddress;
        private String website;
        private String timezone;
        private String verificationStatus;
        private boolean active;
        private OrgRole myRole;
        private long memberCount;
        private Instant createdAt;
    }

    @Data
    public static class InviteMemberRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Valid email is required")
        private String email;

        @NotNull(message = "Role is required")
        private OrgRole role;
    }

    @Data
    public static class UpdateMemberRoleRequest {
        @NotNull(message = "Role is required")
        private OrgRole role;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MemberResponse {
        private UUID id;
        private UUID userId;
        private String fullName;
        private String email;
        private String jobTitle;
        private OrgRole role;
        private Instant joinedAt;
    }

    @Data
    public static class CreateTeamRequest {
        @NotBlank(message = "Team name is required")
        @Size(max = 140)
        private String name;

        @Size(max = 1000)
        private String description;

        private UUID departmentId;
    }

    @Data
    public static class TeamMemberRequest {
        @NotNull(message = "User ID is required")
        private UUID userId;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TeamResponse {
        private UUID id;
        private UUID organizationId;
        private UUID departmentId;
        private String name;
        private String description;
        private List<TeamMemberResponse> members;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TeamMemberResponse {
        private UUID userId;
        private String fullName;
        private String email;
        private String jobTitle;
        private Instant joinedAt;
    }
}
