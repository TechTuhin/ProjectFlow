package com.projectflow.notification;

public interface EmailService {
    void sendEmail(String to, String subject, String htmlBody, String textBody);
    void sendWelcomeEmail(String to, String fullName);
    void sendVerificationEmail(String to, String fullName, String verificationLink);
    void sendPasswordResetEmail(String to, String fullName, String resetLink);
    void sendTaskAssignedEmail(String to, String fullName, String taskTitle, String projectName, String taskLink);
    void sendProjectInvitationEmail(String to, String fullName, String orgName, String projectName, String link);
    void sendOrganizationInvitationEmail(String to, String fullName, String orgName, String roleLabel, String department, String link, long expiryHours);
    void sendJoinRequestDecisionEmail(String to, String fullName, String orgName, String roleLabel, boolean approved, String note, String link);
    void sendDeadlineReminderEmail(String to, String fullName, String taskTitle, String dueDate, String link);
    void sendMentionEmail(String to, String fullName, String actorName, String context, String link);
}
