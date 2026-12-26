package com.projectflow.common;

public final class Enums {

    private Enums() {}

    public enum Role {
        SUPER_ADMIN,
        ORGANIZATION_ADMIN,
        CEO,
        PROJECT_MANAGER,
        MARKETING_MANAGER,
        EMPLOYEE,
        TEAM_MEMBER,
        CLIENT
    }

    public enum OrgRole {
        ORGANIZATION_ADMIN,
        CEO,
        PROJECT_MANAGER,
        MARKETING_MANAGER,
        EMPLOYEE,
        TEAM_MEMBER
    }

    public enum ProjectRole {
        PROJECT_MANAGER,
        TEAM_MEMBER,
        EMPLOYEE,
        CLIENT
    }

    public enum OrgVerificationStatus {
        PENDING_VERIFICATION,
        ACTIVE,
        SUSPENDED
    }

    public enum InvitationType {
        USER,
        CLIENT
    }

    public enum ClientAccessStatus {
        PENDING,
        APPROVED,
        REJECTED,
        REVOKED
    }

    public enum JoinRequestStatus {
        PENDING,
        APPROVED,
        REJECTED,
        CANCELLED
    }

    public enum AuthProvider {
        LOCAL,
        GOOGLE
    }

    public enum ProjectStatus {
        DRAFT,
        SENT,
        UNDER_REVIEW,
        ACCEPTED,
        REJECTED,
        NEGOTIATION,
        PLANNING,
        IN_PROGRESS,
        ON_HOLD,
        SUBMITTED,
        CLIENT_REVIEW,
        REVISION_REQUIRED,
        COMPLETED,
        CANCELLED,
        ARCHIVED
    }

    public enum ProjectRequestType {
        ORG_TO_ORG,
        ORG_TO_CLIENT,
        CLIENT_TO_ORG
    }

    public enum ProjectRequestStatus {
        PENDING,
        UNDER_REVIEW,
        CHANGES_REQUESTED,
        ACCEPTED,
        REJECTED,
        CANCELLED
    }

    public enum MilestoneStatus {
        PENDING,
        IN_PROGRESS,
        COMPLETED,
        CANCELLED
    }

    public enum ReviewStatus {
        PENDING,
        IN_REVIEW,
        APPROVED,
        REVISION_REQUIRED,
        REJECTED
    }

    public enum Priority {
        LOW,
        MEDIUM,
        HIGH,
        CRITICAL
    }

    public enum TaskStatus {
        TODO,
        ASSIGNED,
        IN_PROGRESS,
        IN_REVIEW,
        BLOCKED,
        SUBMITTED,
        REVISION_REQUIRED,
        COMPLETED,
        CANCELLED,
        DONE
    }

    public enum DependencyType {
        BLOCKS,
        RELATES_TO
    }

    public enum ChatRoomType {
        DIRECT,
        PROJECT
    }

    public enum MessageType {
        TEXT,
        SYSTEM
    }

    public enum NotificationType {
        WELCOME,
        EMAIL_VERIFICATION,
        PASSWORD_RESET,
        TASK_ASSIGNED,
        TASK_UPDATED,
        TASK_SUBMITTED,
        TASK_REVISION_REQUIRED,
        TASK_APPROVED,
        PROJECT_INVITATION,
        PROJECT_REQUEST,
        PROJECT_REQUEST_UPDATED,
        DEADLINE_REMINDER,
        MENTION,
        CHAT_MESSAGE,
        ANNOUNCEMENT,
        AI_READY,
        CLIENT_ACCESS_REQUEST,
        CLIENT_ACCESS_APPROVED,
        JOIN_REQUEST_SUBMITTED,
        JOIN_REQUEST_APPROVED,
        JOIN_REQUEST_REJECTED
    }

    public enum StorageProvider {
        LOCAL,
        S3
    }

    public enum AiFeatureType {
        GENERAL_CHAT,
        TASK_DESCRIPTION,
        BREAK_INTO_SUBTASKS,
        PROJECT_SUMMARY,
        WEEKLY_REPORT,
        PRIORITY_SUGGESTION,
        DISCUSSION_SUMMARY
    }

    public enum AiGenerationStatus {
        PENDING_APPROVAL,
        APPROVED,
        REJECTED,
        APPLIED
    }
}
