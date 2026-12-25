package com.projectflow.notification;

import com.projectflow.notification.EmailTemplates.RenderedEmail;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.email.provider", havingValue = "log", matchIfMissing = true)
public class LogEmailService implements EmailService {

    @Async
    @Override
    public void sendEmail(String to, String subject, String htmlBody, String textBody) {
        log.info("[EMAIL:LOG] To={} | Subject={} | Body={}", to, subject, textBody);
    }

    @Async
    @Override
    public void sendWelcomeEmail(String to, String fullName) {
        logRendered(to, EmailTemplates.welcome(fullName));
    }

    @Async
    @Override
    public void sendVerificationEmail(String to, String fullName, String verificationLink) {
        logRendered(to, EmailTemplates.verification(fullName, verificationLink));
    }

    @Async
    @Override
    public void sendPasswordResetEmail(String to, String fullName, String resetLink) {
        logRendered(to, EmailTemplates.passwordReset(fullName, resetLink));
    }

    @Async
    @Override
    public void sendTaskAssignedEmail(String to, String fullName, String taskTitle, String projectName, String taskLink) {
        logRendered(to, EmailTemplates.taskAssigned(fullName, taskTitle, projectName, taskLink));
    }

    @Async
    @Override
    public void sendProjectInvitationEmail(String to, String fullName, String orgName, String projectName, String link) {
        logRendered(to, EmailTemplates.projectInvitation(fullName, orgName, projectName, link));
    }

    @Async
    @Override
    public void sendOrganizationInvitationEmail(String to, String fullName, String orgName, String roleLabel, String department, String link, long expiryHours) {
        logRendered(to, EmailTemplates.organizationInvitation(fullName, orgName, roleLabel, department, link, expiryHours));
    }

    @Async
    @Override
    public void sendJoinRequestDecisionEmail(String to, String fullName, String orgName, String roleLabel, boolean approved, String note, String link) {
        logRendered(to, EmailTemplates.joinRequestDecision(fullName, orgName, roleLabel, approved, note, link));
    }

    @Async
    @Override
    public void sendDeadlineReminderEmail(String to, String fullName, String taskTitle, String dueDate, String link) {
        logRendered(to, EmailTemplates.deadlineReminder(fullName, taskTitle, dueDate, link));
    }

    @Async
    @Override
    public void sendMentionEmail(String to, String fullName, String actorName, String context, String link) {
        logRendered(to, EmailTemplates.mention(fullName, actorName, context, link));
    }

    private void logRendered(String to, RenderedEmail rendered) {
        log.info("[EMAIL:LOG] To={} | Subject={} | Body={}", to, rendered.subject(), rendered.textBody());
    }
}
