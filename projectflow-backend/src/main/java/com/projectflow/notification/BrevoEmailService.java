package com.projectflow.notification;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.config.AppProperties;
import com.projectflow.notification.EmailTemplates.RenderedEmail;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.email.provider", havingValue = "brevo")
public class BrevoEmailService implements EmailService {

    private static final String DEFAULT_API_URL = "https://api.brevo.com/v3/smtp/email";
    private static final int DEFAULT_TIMEOUT_SECONDS = 15;

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String apiUrl;
    private final String fromEmail;
    private final String fromName;
    private final Duration timeout;

    public BrevoEmailService(AppProperties appProperties, ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        AppProperties.Email emailProps = appProperties.getEmail();
        AppProperties.Email.Brevo brevoProps = emailProps.getBrevo();

        this.fromEmail = emailProps.getFrom();
        this.fromName = emailProps.getFromName();
        this.apiKey = brevoProps.getApiKey();
        this.apiUrl = StringUtils.hasText(brevoProps.getApiUrl())
                ? brevoProps.getApiUrl().trim()
                : DEFAULT_API_URL;
        int timeoutSeconds = brevoProps.getTimeoutSeconds() > 0
                ? brevoProps.getTimeoutSeconds()
                : DEFAULT_TIMEOUT_SECONDS;
        this.timeout = Duration.ofSeconds(timeoutSeconds);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(this.timeout)
                .build();

        if (!StringUtils.hasText(this.apiKey)) {
            log.warn("[EMAIL:BREVO] BREVO_API_KEY is not configured; emails will fail to send until it is set.");
        }
        if (!StringUtils.hasText(this.fromEmail) || this.fromEmail.endsWith(".local")) {
            log.warn("[EMAIL:BREVO] EMAIL_FROM ('{}') should be a verified sender address in Brevo.", this.fromEmail);
        }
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
        if (!StringUtils.hasText(this.apiKey)) {
            log.error("[EMAIL:BREVO] Cannot send '{}' to {}: BREVO_API_KEY is not configured.", subject, to);
            return;
        }
        if (!StringUtils.hasText(this.fromEmail)) {
            log.error("[EMAIL:BREVO] Cannot send '{}' to {}: EMAIL_FROM is not configured.", subject, to);
            return;
        }
        if (!StringUtils.hasText(to)) {
            log.error("[EMAIL:BREVO] Cannot send '{}': recipient email is blank.", subject);
            return;
        }

        try {
            Map<String, Object> sender = new LinkedHashMap<>();
            sender.put("email", this.fromEmail.trim());
            if (StringUtils.hasText(this.fromName)) {
                sender.put("name", this.fromName.trim());
            }

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("sender", sender);
            payload.put("to", List.of(Map.of("email", to.trim())));
            payload.put("subject", subject != null ? subject : "");
            if (StringUtils.hasText(htmlBody)) {
                payload.put("htmlContent", htmlBody);
            }
            if (StringUtils.hasText(textBody)) {
                payload.put("textContent", textBody);
            }

            String jsonBody = objectMapper.writeValueAsString(payload);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(this.apiUrl))
                    .timeout(this.timeout)
                    .header("api-key", this.apiKey.trim())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                String messageId = extractMessageId(response.body());
                log.info("[EMAIL:BREVO] Sent '{}' to {}{}",
                        subject, to, messageId != null ? " (messageId=" + messageId + ")" : "");
            } else {
                log.error("[EMAIL:BREVO] Failed to send '{}' to {}: HTTP {} - {}",
                        subject, to, status, truncate(response.body(), 300));
            }
        } catch (Exception ex) {
            log.error("[EMAIL:BREVO] Failed to send '{}' to {}: {}", subject, to, ex.getMessage());
        }
    }

    private String extractMessageId(String responseBody) {
        if (!StringUtils.hasText(responseBody)) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            String id = root.path("messageId").asText("");
            return StringUtils.hasText(id) ? id : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private String truncate(String input, int maxLen) {
        if (input == null) {
            return "";
        }
        String singleLine = input.replaceAll("\\s+", " ").trim();
        return singleLine.length() <= maxLen ? singleLine : singleLine.substring(0, maxLen) + "...";
    }
}
