package com.projectflow.organization;

import com.projectflow.common.Enums.JoinRequestStatus;
import com.projectflow.common.Enums.OrgRole;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

public final class JoinRequestDtos {

    private JoinRequestDtos() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PublicOrganizationItem {
        private UUID id;
        private String name;
        private String slug;
        private String description;
        private String organizationType;
        private String country;
        private String city;
        private String website;
        private String logoUrl;
        private OrgRole myMembershipRole;
        private UUID myJoinRequestId;
        private JoinRequestStatus myJoinRequestStatus;
        private OrgRole myRequestedRole;
    }

    @Data
    public static class CreateJoinRequest {
        @NotNull(message = "Organization ID is required")
        private UUID organizationId;

        @NotNull(message = "Requested role is required")
        private OrgRole requestedRole;

        @Size(max = 1000, message = "Message must be 1000 characters or fewer")
        private String message;
    }

    @Data
    public static class ReviewJoinRequest {
        /** Optional role override on approval (strictly EMPLOYEE, PROJECT_MANAGER, or TEAM_MEMBER). */
        private OrgRole approvedRole;

        @Size(max = 1000, message = "Note must be 1000 characters or fewer")
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class JoinRequestResponse {
        private UUID id;
        private UUID organizationId;
        private String organizationName;
        private UUID userId;
        private String userFullName;
        private String userEmail;
        private String jobTitle;
        private String department;
        private OrgRole requestedRole;
        private String message;
        private JoinRequestStatus status;
        private UUID reviewedBy;
        private String reviewedByName;
        private Instant reviewedAt;
        private String reviewNote;
        private Instant createdAt;
        private Instant updatedAt;
    }
}
