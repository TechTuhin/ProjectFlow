package com.projectflow.notification;

import com.projectflow.config.AppProperties;
import com.projectflow.notification.EmailTemplates.RenderedEmail;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.ses.SesClient;
import software.amazon.awssdk.services.ses.model.*;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.email.provider", havingValue = "ses")
public class SesEmailService implements EmailService {

    private final SesClient sesClient;
    private final String fromEmail;

    public SesEmailService(AppProperties appProperties) {
        this.fromEmail = appProperties.getEmail().getFrom();
        this.sesClient = SesClient.builder()
                .region(Region.of(appProperties.getEmail().getAwsRegion()))
                .build();
    }

    @Async
    @Override
    public void sendEmail(String to, String subject, String htmlBody, String textBody) {
        dispatch(to, subject, htmlBody, textBody);
    }

    @Async
    @Override
    public void sendWelcomeEmail(String to, String fullName) {
        sendRendered(to, EmailTemplates.welcome(fullName));
    }

    @Async
    @Override
    public void sendVerificationEmail(String to, String fullName, String verificationLink) {
        sendRendered(to, EmailTemplates.verification(fullName, verificationLink));
    }

    @Async
    @Override
    public void sendPasswordResetEmail(String to, String fullName, String resetLink) {
        sendRendered(to, EmailTemplates.passwordReset(fullName, resetLink));
    }

    @Async
    @Override
    public void sendTaskAssignedEmail(String to, String fullName, String taskTitle, String projectName, String taskLink) {
        sendRendered(to, EmailTemplates.taskAssigned(fullName, taskTitle, projectName, taskLink));
    }

    @Async
    @Override
    public void sendProjectInvitationEmail(String to, String fullName, String orgName, String projectName, String link) {
        sendRendered(to, EmailTemplates.projectInvitation(fullName, orgName, projectName, link));
    }

    @Async
    @Override
    public void sendOrganizationInvitationEmail(String to, String fullName, String orgName, String roleLabel, String department, String link, long expiryHours) {
        sendRendered(to, EmailTemplates.organizationInvitation(fullName, orgName, roleLabel, department, link, expiryHours));
    }

    @Async
    @Override
    public void sendJoinRequestDecisionEmail(String to, String fullName, String orgName, String roleLabel, boolean approved, String note, String link) {
        sendRendered(to, EmailTemplates.joinRequestDecision(fullName, orgName, roleLabel, approved, note, link));
    }

    @Async
    @Override
    public void sendDeadlineReminderEmail(String to, String fullName, String taskTitle, String dueDate, String link) {
        sendRendered(to, EmailTemplates.deadlineReminder(fullName, taskTitle, dueDate, link));
    }

    @Async
    @Override
    public void sendMentionEmail(String to, String fullName, String actorName, String context, String link) {
        sendRendered(to, EmailTemplates.mention(fullName, actorName, context, link));
    }

    private void sendRendered(String to, RenderedEmail rendered) {
        dispatch(to, rendered.subject(), rendered.htmlBody(), rendered.textBody());
    }

    private void dispatch(String to, String subject, String htmlBody, String textBody) {
        try {
            SendEmailRequest request = SendEmailRequest.builder()
                    .source(fromEmail)
                    .destination(Destination.builder().toAddresses(to).build())
                    .message(Message.builder()
                            .subject(Content.builder().data(subject).charset("UTF-8").build())
                            .body(Body.builder()
                                    .html(Content.builder().data(htmlBody).charset("UTF-8").build())
                                    .text(Content.builder().data(textBody).charset("UTF-8").build())
                                    .build())
                            .build())
                    .build();
            sesClient.sendEmail(request);
            log.info("[EMAIL:SES] Sent '{}' to {}", subject, to);
        } catch (Exception ex) {
            log.error("[EMAIL:SES] Failed to send '{}' to {}: {}", subject, to, ex.getMessage());
        }
    }
}
