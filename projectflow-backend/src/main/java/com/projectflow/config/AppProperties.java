package com.projectflow.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private String frontendUrl = "http://localhost:5173";
    private Cors cors = new Cors();
    private Jwt jwt = new Jwt();
    private RateLimit rateLimit = new RateLimit();
    private Storage storage = new Storage();
    private Email email = new Email();
    private Ai ai = new Ai();
    private Reminders reminders = new Reminders();
    private Bootstrap bootstrap = new Bootstrap();
    private Auth auth = new Auth();
    private Google google = new Google();

    @Data
    public static class Auth {
        private boolean cookieSecure = false;
        private String cookieSameSite = "Lax";
        private boolean requireEmailVerification = true;
        private long invitationExpiryHours = 72L;
    }

    @Data
    public static class Google {
        private String clientId = "";
        private String clientSecret = "";
    }

    @Data
    public static class Cors {
        private List<String> allowedOrigins = List.of("http://localhost:5173", "http://localhost:3000");
    }

    @Data
    public static class Jwt {
        private String secret;
        private long accessTokenExpirationMs = 900_000L;
        private long refreshTokenExpirationMs = 604_800_000L;
    }

    @Data
    public static class RateLimit {
        private boolean enabled = true;
        private int requestsPerMinute = 120;
        private int authRequestsPerMinute = 20;
    }

    @Data
    public static class Storage {
        private String provider = "local";
        private String localDir = "uploads";
        private S3 s3 = new S3();

        @Data
        public static class S3 {
            private String bucket = "";
            private String region = "us-east-1";
        }
    }

    @Data
    public static class Email {
        private String provider = "log";
        private String from = "no-reply@projectflow.local";
        private String fromName = "ProjectFlow";
        private String awsRegion = "us-east-1";
        private Brevo brevo = new Brevo();

        @Data
        public static class Brevo {
            private String apiKey = "";
            private String apiUrl = "https://api.brevo.com/v3/smtp/email";
            private int timeoutSeconds = 15;
        }
    }

    @Data
    public static class Ai {
        private String provider = "openai-compatible";
        private String apiUrl = "https://api.openai.com/v1/chat/completions";
        private String apiKey = "";
        private String model = "gpt-4o-mini";
        private int timeoutSeconds = 30;
    }

    @Data
    public static class Reminders {
        private boolean enabled = true;
        private String cron = "0 0 8 * * *";
    }

    @Data
    public static class Bootstrap {
        private String superAdminEmail = "";
        private String superAdminPassword = "";
    }
}
