package com.projectflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.config.AppProperties;
import com.projectflow.notification.BrevoEmailService;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.EmailTemplates;
import com.projectflow.notification.LogEmailService;
import com.projectflow.notification.SesEmailService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

class BrevoEmailServiceTest {

    private HttpServer server;
    private String serverUrl;
    private final AtomicInteger requestCount = new AtomicInteger();
    private final AtomicReference<String> receivedMethod = new AtomicReference<>();
    private final AtomicReference<String> receivedApiKey = new AtomicReference<>();
    private final AtomicReference<String> receivedContentType = new AtomicReference<>();
    private final AtomicReference<String> receivedAccept = new AtomicReference<>();
    private final AtomicReference<String> receivedBody = new AtomicReference<>();
    private int responseStatus = 201;
    private String responseBody = "{\"messageId\":\"<test-id@brevo>\"}";

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void startServer() throws IOException {
        requestCount.set(0);
        receivedMethod.set(null);
        receivedApiKey.set(null);
        receivedContentType.set(null);
        receivedAccept.set(null);
        receivedBody.set(null);
        responseStatus = 201;
        responseBody = "{\"messageId\":\"<test-id@brevo>\"}";

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v3/smtp/email", exchange -> {
            requestCount.incrementAndGet();
            receivedMethod.set(exchange.getRequestMethod());
            receivedApiKey.set(exchange.getRequestHeaders().getFirst("api-key"));
            receivedContentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            receivedAccept.set(exchange.getRequestHeaders().getFirst("Accept"));
            receivedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));

            byte[] bytes = responseBody.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(responseStatus, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        serverUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/v3/smtp/email";
    }

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    private AppProperties buildProperties(String apiKey) {
        AppProperties props = new AppProperties();
        props.getEmail().setProvider("brevo");
        props.getEmail().setFrom("noreply@example.com");
        props.getEmail().setFromName("ProjectFlow Team");
        props.getEmail().getBrevo().setApiKey(apiKey);
        props.getEmail().getBrevo().setApiUrl(serverUrl);
        props.getEmail().getBrevo().setTimeoutSeconds(5);
        return props;
    }

    @Test
    void sendsTransactionalVerificationEmailWithExpectedPayloadAndHeaders() throws Exception {
        BrevoEmailService service = new BrevoEmailService(buildProperties("xkeysib-test-secret"), objectMapper);

        service.sendVerificationEmail(
                "alice@example.com",
                "Alice <Admin>",
                "https://app.example.com/verify-email?token=abc&ref=1"
        );

        assertThat(requestCount.get()).isEqualTo(1);
        assertThat(receivedMethod.get()).isEqualTo("POST");
        assertThat(receivedApiKey.get()).isEqualTo("xkeysib-test-secret");
        assertThat(receivedContentType.get()).isEqualTo("application/json");
        assertThat(receivedAccept.get()).isEqualTo("application/json");

        JsonNode json = objectMapper.readTree(receivedBody.get());
        assertThat(json.path("sender").path("email").asText()).isEqualTo("noreply@example.com");
        assertThat(json.path("sender").path("name").asText()).isEqualTo("ProjectFlow Team");
        assertThat(json.path("to").get(0).path("email").asText()).isEqualTo("alice@example.com");
        assertThat(json.path("subject").asText()).isEqualTo("Verify your ProjectFlow email");
        assertThat(json.path("htmlContent").asText())
                .contains("ProjectFlow")
                .contains("Alice &lt;Admin&gt;")
                .contains("Verify Email")
                .contains("expires in 24 hours")
                .contains("href=\"https://app.example.com/verify-email?token=abc&amp;ref=1\"");
        assertThat(json.path("textContent").asText())
                .contains("https://app.example.com/verify-email?token=abc&ref=1")
                .contains("24 hours");
    }

    @Test
    void rendersBrandedTemplatesWithSafeGreetingsAndSanitizedUrls() {
        EmailTemplates.RenderedEmail invite = EmailTemplates.projectInvitation(
                "invitee@company.com",
                "Acme Corp",
                "Client Portal",
                "javascript:alert(1)"
        );
        assertThat(invite.htmlBody())
                .contains("Hello,")
                .doesNotContain("Hi invitee@company.com")
                .contains("Accept Invitation")
                .doesNotContain("javascript:alert(1)")
                .contains("href=\"#\"");

        EmailTemplates.RenderedEmail reset = EmailTemplates.passwordReset(
                "Sam",
                "https://app.example.com/reset-password?token=tok123"
        );
        assertThat(reset.htmlBody())
                .contains("Hi Sam,")
                .contains("Reset Password")
                .contains("expires in 1 hour")
                .contains("https://app.example.com/reset-password?token=tok123");
        assertThat(reset.textBody())
                .contains("expires in 1 hour")
                .contains("https://app.example.com/reset-password?token=tok123");

        EmailTemplates.RenderedEmail orgInvite = EmailTemplates.organizationInvitation(
                "pm@company.com",
                "Acme Corp",
                "Project Manager",
                "Delivery",
                "https://app.example.com/register?type=user&invite=tok999",
                72
        );
        assertThat(orgInvite.subject()).contains("Acme Corp").contains("Project Manager");
        assertThat(orgInvite.htmlBody())
                .contains("Hello,")
                .contains("Project Manager")
                .contains("Delivery")
                .contains("expires in 72 hours")
                .contains("https://app.example.com/register?type=user&amp;invite=tok999");
        assertThat(orgInvite.textBody())
                .contains("Project Manager")
                .contains("Acme Corp")
                .contains("https://app.example.com/register?type=user&invite=tok999");

        EmailTemplates.RenderedEmail approvedEmail = EmailTemplates.joinRequestDecision(
                "Jordan",
                "Acme Corp",
                "Project Manager",
                true,
                "Welcome aboard!",
                "https://app.example.com/project-manager/dashboard"
        );
        assertThat(approvedEmail.subject()).contains("Approved").contains("Acme Corp").contains("Project Manager");
        assertThat(approvedEmail.htmlBody()).contains("Hi Jordan,").contains("Welcome aboard!").contains("Open Workspace");
    }

    @Test
    void handlesNon2xxResponseGracefully() {
        responseStatus = 401;
        responseBody = "{\"code\":\"unauthorized\",\"message\":\"Key not found\"}";
        BrevoEmailService service = new BrevoEmailService(buildProperties("bad-key"), objectMapper);

        assertThatCode(() -> service.sendPasswordResetEmail(
                "bob@example.com", "Bob", "https://app.example.com/reset-password?token=xyz"
        )).doesNotThrowAnyException();

        assertThat(requestCount.get()).isEqualTo(1);
    }

    @Test
    void skipsHttpCallWhenApiKeyIsMissing() {
        BrevoEmailService service = new BrevoEmailService(buildProperties(""), objectMapper);

        assertThatCode(() -> service.sendWelcomeEmail("carol@example.com", "Carol"))
                .doesNotThrowAnyException();

        assertThat(requestCount.get()).isZero();
    }

    @Test
    void conditionalBeanSelectionLoadsOnlyBrevoWhenConfigured() {
        ApplicationContextRunner contextRunner = new ApplicationContextRunner()
                .withUserConfiguration(TestMailConfig.class, LogEmailService.class, BrevoEmailService.class, SesEmailService.class);

        contextRunner
                .withPropertyValues(
                        "app.email.provider=brevo",
                        "app.email.from=noreply@example.com",
                        "app.email.brevo.api-key=test-key"
                )
                .run(context -> {
                    assertThat(context).hasSingleBean(EmailService.class);
                    assertThat(context).hasSingleBean(BrevoEmailService.class);
                    assertThat(context).doesNotHaveBean(LogEmailService.class);
                    assertThat(context).doesNotHaveBean(SesEmailService.class);
                });

        contextRunner
                .run(context -> {
                    assertThat(context).hasSingleBean(EmailService.class);
                    assertThat(context).hasSingleBean(LogEmailService.class);
                    assertThat(context).doesNotHaveBean(BrevoEmailService.class);
                });
    }

    @Configuration
    @EnableConfigurationProperties(AppProperties.class)
    static class TestMailConfig {
        @Bean
        ObjectMapper objectMapper() {
            return new ObjectMapper();
        }
    }
}
