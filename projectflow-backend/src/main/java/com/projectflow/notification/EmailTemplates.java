package com.projectflow.notification;

/**
 * Shared, email-client-safe HTML and plain-text templates for all ProjectFlow transactional emails.
 * All dynamic values and URLs are escaped/sanitized before interpolation.
 */
public final class EmailTemplates {

    public record RenderedEmail(String subject, String htmlBody, String textBody) {}

    private EmailTemplates() {}

    public static RenderedEmail welcome(String fullName) {
        String greeting = formatGreeting(fullName);
        String subject = "Welcome to ProjectFlow";
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    Your <strong>ProjectFlow</strong> account has been created. Once your email is verified (if required), you can collaborate with your teams, track projects, and manage tasks from one workspace.
                </p>
                """.formatted(escapeHtml(greeting));

        String html = wrapLayout(
                "Welcome aboard",
                "Your ProjectFlow workspace is ready",
                bodyHtml,
                null,
                null,
                null,
                "You received this email because a ProjectFlow account was created using this address."
        );
        String text = greeting + "\n\n"
                + "Your ProjectFlow account has been created. Once your email is verified (if required), "
                + "you can collaborate with your teams, track projects, and manage tasks from one workspace.\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail verification(String fullName, String verificationLink) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(verificationLink);
        String subject = "Verify your ProjectFlow email";
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#404040;">
                    Please confirm your email address to activate your ProjectFlow account and finish setting up access.
                </p>
                """.formatted(escapeHtml(greeting));

        String html = wrapLayout(
                "Verify your email",
                "Confirm your address to activate your ProjectFlow account",
                bodyHtml,
                "Verify Email",
                safeLink,
                "This verification link expires in 24 hours and can only be used once.",
                "If you did not create a ProjectFlow account, you can safely ignore this email."
        );
        String text = greeting + "\n\n"
                + "Please verify your email address to activate your ProjectFlow account:\n"
                + safeText(verificationLink) + "\n\n"
                + "This link expires in 24 hours and can only be used once.\n"
                + "If you did not create a ProjectFlow account, you can safely ignore this email.\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail passwordReset(String fullName, String resetLink) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(resetLink);
        String subject = "Reset your ProjectFlow password";
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#404040;">
                    We received a request to reset your ProjectFlow password. Click the button below to choose a new password (minimum 12 characters).
                </p>
                """.formatted(escapeHtml(greeting));

        String html = wrapLayout(
                "Reset your password",
                "Use this single-use link to set a new password",
                bodyHtml,
                "Reset Password",
                safeLink,
                "This reset link expires in 1 hour and can only be used once. Resetting your password will sign out active sessions.",
                "If you did not request a password reset, you can safely ignore this email — your password will remain unchanged."
        );
        String text = greeting + "\n\n"
                + "We received a request to reset your ProjectFlow password.\n"
                + "Use the link below to set a new password (minimum 12 characters):\n"
                + safeText(resetLink) + "\n\n"
                + "This link expires in 1 hour and can only be used once. Resetting your password will sign out active sessions.\n"
                + "If you did not request a password reset, you can safely ignore this email.\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail taskAssigned(String fullName, String taskTitle, String projectName, String taskLink) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(taskLink);
        String subject = "Task Assigned: " + safeText(taskTitle);
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    You have been assigned a new task in <strong>%s</strong>:
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="margin:0 0 18px;border:1px solid #e5e2d9;border-radius:8px;background:#faf9f5;">
                    <tr>
                        <td style="padding:14px 16px;">
                            <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin-bottom:4px;">Task</div>
                            <div style="font-size:15px;font-weight:700;color:#141414;">%s</div>
                        </td>
                    </tr>
                </table>
                """.formatted(escapeHtml(greeting), escapeHtml(projectName), escapeHtml(taskTitle));

        String html = wrapLayout(
                "New task assigned",
                "You have work waiting in " + safeText(projectName),
                bodyHtml,
                "View Task",
                safeLink,
                null,
                "You received this notification because you were assigned to a task in ProjectFlow."
        );
        String text = greeting + "\n\n"
                + "You were assigned the task '" + safeText(taskTitle) + "' in project '" + safeText(projectName) + "'.\n"
                + "View task: " + safeText(taskLink) + "\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail organizationInvitation(
            String fullName,
            String orgName,
            String roleLabel,
            String department,
            String link,
            long expiryHours) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(link);
        String cleanRole = (roleLabel == null || roleLabel.isBlank()) ? "Employee" : roleLabel.trim();
        String subject = "You're invited to join " + safeText(orgName) + " as " + safeText(cleanRole);
        String deptRow = (department != null && !department.isBlank())
                ? """
                    <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin:8px 0 4px;">Department</div>
                    <div style="font-size:14px;font-weight:600;color:#262626;">%s</div>
                  """.formatted(escapeHtml(department.trim()))
                : "";
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    <strong>%s</strong> has invited you to join their ProjectFlow workspace as <strong>%s</strong>.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="margin:0 0 18px;border:1px solid #e5e2d9;border-left:4px solid #d6a52c;border-radius:8px;background:#faf9f5;">
                    <tr>
                        <td style="padding:14px 16px;">
                            <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin-bottom:4px;">Organization</div>
                            <div style="font-size:14px;font-weight:700;color:#141414;margin-bottom:8px;">%s</div>
                            <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin-bottom:4px;">Assigned Role</div>
                            <div style="font-size:14px;font-weight:700;color:#8a6814;">%s</div>
                            %s
                        </td>
                    </tr>
                </table>
                """.formatted(
                escapeHtml(greeting),
                escapeHtml(orgName),
                escapeHtml(cleanRole),
                escapeHtml(orgName),
                escapeHtml(cleanRole),
                deptRow
        );

        String expiryNote = expiryHours > 0
                ? "This invitation link expires in " + expiryHours + " hours and can only be used once. Do not forward this email."
                : "For your security, do not forward this invitation link to anyone else.";
        String html = wrapLayout(
                "Join " + safeText(orgName),
                "Invited as " + safeText(cleanRole) + " on ProjectFlow",
                bodyHtml,
                "Accept Invitation",
                safeLink,
                expiryNote,
                "If you were not expecting this invitation, you can safely ignore this email."
        );
        String text = greeting + "\n\n"
                + safeText(orgName) + " has invited you to join their ProjectFlow workspace as " + safeText(cleanRole)
                + ((department != null && !department.isBlank()) ? " (Department: " + safeText(department.trim()) + ")" : "")
                + ".\n\nAccept invitation:\n" + safeText(link) + "\n\n"
                + expiryNote + "\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail joinRequestDecision(
            String fullName,
            String orgName,
            String roleLabel,
            boolean approved,
            String note,
            String link) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(link);
        String cleanRole = (roleLabel == null || roleLabel.isBlank()) ? "Employee" : roleLabel.trim();
        String subject = approved
                ? "Approved: You joined " + safeText(orgName) + " as " + safeText(cleanRole)
                : "Update on your join request to " + safeText(orgName);
        String noteHtml = (note != null && !note.isBlank())
                ? """
                    <div style="margin:0 0 16px;padding:12px 14px;background:#faf9f5;border:1px solid #e5e2d9;border-left:3px solid %s;border-radius:6px;font-size:13px;color:#404040;">
                        <strong>Note from organization:</strong> %s
                    </div>
                  """.formatted(approved ? "#16a34a" : "#737373", escapeHtml(note.trim()))
                : "";
        String bodyHtml = approved
                ? """
                    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                        Great news! Your request to join <strong>%s</strong> has been approved with the role <strong>%s</strong>.
                    </p>
                    %s
                  """.formatted(escapeHtml(greeting), escapeHtml(orgName), escapeHtml(cleanRole), noteHtml)
                : """
                    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                        Your request to join <strong>%s</strong> as <strong>%s</strong> was not approved at this time.
                    </p>
                    %s
                  """.formatted(escapeHtml(greeting), escapeHtml(orgName), escapeHtml(cleanRole), noteHtml);

        String html = wrapLayout(
                approved ? "Join Request Approved" : "Join Request Update",
                subject,
                bodyHtml,
                approved ? "Open Workspace" : "View Organizations",
                safeLink,
                null,
                "You received this email because you submitted a join request on ProjectFlow."
        );
        String text = greeting + "\n\n"
                + (approved
                ? "Your request to join '" + safeText(orgName) + "' has been approved as " + safeText(cleanRole) + "."
                : "Your request to join '" + safeText(orgName) + "' as " + safeText(cleanRole) + " was not approved at this time.")
                + ((note != null && !note.isBlank()) ? "\nNote: " + safeText(note.trim()) : "")
                + "\nOpen ProjectFlow: " + safeText(link) + "\n\n— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail projectInvitation(String fullName, String orgName, String projectName, String link) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(link);
        String subject = "Invitation to " + safeText(projectName) + " — " + safeText(orgName);
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    You have been invited to join <strong>%s</strong> (%s) on ProjectFlow.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="margin:0 0 18px;border:1px solid #e5e2d9;border-radius:8px;background:#faf9f5;">
                    <tr>
                        <td style="padding:14px 16px;">
                            <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin-bottom:4px;">Organization</div>
                            <div style="font-size:14px;font-weight:700;color:#141414;margin-bottom:8px;">%s</div>
                            <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#737373;margin-bottom:4px;">Workspace / Project</div>
                            <div style="font-size:14px;font-weight:600;color:#262626;">%s</div>
                        </td>
                    </tr>
                </table>
                """.formatted(
                escapeHtml(greeting),
                escapeHtml(projectName),
                escapeHtml(orgName),
                escapeHtml(orgName),
                escapeHtml(projectName)
        );

        String html = wrapLayout(
                "You're invited",
                "Join " + safeText(orgName) + " on ProjectFlow",
                bodyHtml,
                "Accept Invitation",
                safeLink,
                "For your security, do not forward this invitation link to anyone else.",
                "If you were not expecting this invitation, you can safely ignore this email."
        );
        String text = greeting + "\n\n"
                + "You have been invited to join '" + safeText(projectName) + "' in '" + safeText(orgName) + "' on ProjectFlow.\n"
                + "Open invitation: " + safeText(link) + "\n\n"
                + "If you were not expecting this invitation, you can safely ignore this email.\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail deadlineReminder(String fullName, String taskTitle, String dueDate, String link) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(link);
        String subject = "Deadline Reminder: " + safeText(taskTitle);
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    This is a friendly reminder that the following task is approaching its deadline:
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="margin:0 0 18px;border:1px solid #e5e2d9;border-left:4px solid #d6a52c;border-radius:8px;background:#faf9f5;">
                    <tr>
                        <td style="padding:14px 16px;">
                            <div style="font-size:15px;font-weight:700;color:#141414;margin-bottom:4px;">%s</div>
                            <div style="font-size:13px;color:#525252;">Due date: <strong>%s</strong></div>
                        </td>
                    </tr>
                </table>
                """.formatted(escapeHtml(greeting), escapeHtml(taskTitle), escapeHtml(dueDate));

        String html = wrapLayout(
                "Deadline reminder",
                "Task due on " + safeText(dueDate),
                bodyHtml,
                "Open Task",
                safeLink,
                null,
                "You received this reminder for an active task assigned to you in ProjectFlow."
        );
        String text = greeting + "\n\n"
                + "Reminder: task '" + safeText(taskTitle) + "' is due on " + safeText(dueDate) + ".\n"
                + "Open task: " + safeText(link) + "\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    public static RenderedEmail mention(String fullName, String actorName, String context, String link) {
        String greeting = formatGreeting(fullName);
        String safeLink = sanitizeUrl(link);
        String subject = safeText(actorName) + " mentioned you in ProjectFlow";
        String bodyHtml = """
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#262626;">%s</p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#404040;">
                    <strong>%s</strong> mentioned you in a discussion:
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="margin:0 0 18px;border:1px solid #e5e2d9;border-left:4px solid #d6a52c;border-radius:8px;background:#faf9f5;">
                    <tr>
                        <td style="padding:14px 16px;font-size:14px;line-height:1.55;color:#262626;">%s</td>
                    </tr>
                </table>
                """.formatted(escapeHtml(greeting), escapeHtml(actorName), escapeHtml(context));

        String html = wrapLayout(
                "You were mentioned",
                safeText(actorName) + " tagged you in ProjectFlow",
                bodyHtml,
                "View Discussion",
                safeLink,
                null,
                "You received this notification because someone mentioned you in ProjectFlow."
        );
        String text = greeting + "\n\n"
                + safeText(actorName) + " mentioned you:\n\"" + safeText(context) + "\"\n\n"
                + "View discussion: " + safeText(link) + "\n\n"
                + "— The ProjectFlow Team";
        return new RenderedEmail(subject, html, text);
    }

    private static String wrapLayout(
            String heading,
            String preheader,
            String contentHtml,
            String ctaLabel,
            String ctaUrl,
            String note,
            String footerText) {

        StringBuilder ctaBlock = new StringBuilder();
        if (ctaLabel != null && !ctaLabel.isBlank() && ctaUrl != null && !ctaUrl.isBlank()) {
            String escapedUrl = escapeHtml(ctaUrl);
            String escapedLabel = escapeHtml(ctaLabel);
            ctaBlock.append("""
                    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 20px;">
                        <tr>
                            <td align="center" bgcolor="#d6a52c" style="border-radius:8px;">
                                <a href="%s" target="_blank" rel="noopener noreferrer"
                                   style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#141414;text-decoration:none;border-radius:8px;">
                                    %s
                                </a>
                            </td>
                        </tr>
                    </table>
                    <div style="margin:0 0 18px;padding:12px 14px;background:#faf9f5;border:1px solid #e5e2d9;border-radius:6px;font-size:12px;line-height:1.5;color:#525252;word-break:break-all;">
                        If the button does not work, copy and paste this link into your browser:<br />
                        <a href="%s" target="_blank" rel="noopener noreferrer" style="color:#8a6814;text-decoration:underline;">%s</a>
                    </div>
                    """.formatted(escapedUrl, escapedLabel, escapedUrl, escapedUrl));
        }

        String noteBlock = "";
        if (note != null && !note.isBlank()) {
            noteBlock = """
                    <p style="margin:0 0 6px;font-size:13px;line-height:1.55;color:#525252;">%s</p>
                    """.formatted(escapeHtml(note));
        }

        return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="UTF-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                    <title>%s</title>
                </head>
                <body style="margin:0;padding:0;background-color:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#171717;">
                    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">%s</div>
                    <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f4f1ea;padding:32px 16px;">
                        <tr>
                            <td align="center">
                                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e1d6;">
                                    <tr>
                                        <td style="background-color:#141414;padding:22px 32px;border-bottom:3px solid #d6a52c;">
                                            <span style="display:inline-block;width:10px;height:10px;background-color:#d6a52c;border-radius:2px;margin-right:8px;vertical-align:middle;"></span>
                                            <span style="font-size:17px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;vertical-align:middle;">ProjectFlow</span>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:32px;">
                                            <h1 style="margin:0 0 18px;font-size:22px;font-weight:700;letter-spacing:-0.02em;color:#141414;">%s</h1>
                                            %s
                                            %s
                                            %s
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="background-color:#faf9f5;padding:18px 32px;border-top:1px solid #ece8de;">
                                            <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#737373;">%s</p>
                                            <p style="margin:0;font-size:12px;color:#8c8c8c;">&copy; ProjectFlow &middot; Multi-Organization Workspace Platform</p>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                    </table>
                </body>
                </html>
                """.formatted(
                escapeHtml(heading),
                escapeHtml(preheader),
                escapeHtml(heading),
                contentHtml,
                ctaBlock,
                noteBlock,
                escapeHtml(footerText)
        );
    }

    static String formatGreeting(String fullName) {
        if (fullName == null) {
            return "Hello,";
        }
        String trimmed = fullName.trim();
        if (trimmed.isEmpty() || trimmed.contains("@")) {
            return "Hello,";
        }
        return "Hi " + trimmed + ",";
    }

    static String sanitizeUrl(String url) {
        if (url == null) {
            return "";
        }
        String trimmed = url.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        String lower = trimmed.toLowerCase();
        if (lower.startsWith("https://") || lower.startsWith("http://") || trimmed.startsWith("/")) {
            return trimmed;
        }
        return "#";
    }

    static String safeText(String input) {
        return input == null ? "" : input.trim();
    }

    static String escapeHtml(String input) {
        if (input == null) {
            return "";
        }
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
