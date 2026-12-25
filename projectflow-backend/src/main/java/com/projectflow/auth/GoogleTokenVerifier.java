package com.projectflow.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
public class GoogleTokenVerifier {

    private static final Set<String> VALID_ISSUERS = Set.of(
            "https://accounts.google.com",
            "accounts.google.com"
    );

    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;

    public record GoogleIdentity(String sub, String email, String name, String picture) {}

    public boolean isConfigured() {
        return StringUtils.hasText(appProperties.getGoogle().getClientId());
    }

    public GoogleIdentity verify(String idToken) {
        String configuredClientId = appProperties.getGoogle().getClientId();
        if (!StringUtils.hasText(configuredClientId)) {
            throw ApiException.badRequest("Google OAuth2 is not configured on this server");
        }
        if (!StringUtils.hasText(idToken)) {
            throw ApiException.badRequest("Google identity token is required");
        }

        try {
            String url = "https://oauth2.googleapis.com/tokeninfo?id_token="
                    + URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
            HttpResponse<String> res = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(10))
                    .build()
                    .send(HttpRequest.newBuilder(URI.create(url))
                                    .timeout(Duration.ofSeconds(10))
                                    .GET()
                                    .build(),
                            HttpResponse.BodyHandlers.ofString());

            if (res.statusCode() != 200) {
                throw ApiException.unauthorized("Invalid Google identity token");
            }

            JsonNode claims = objectMapper.readTree(res.body());
            if (!configuredClientId.equals(claims.path("aud").asText())) {
                throw ApiException.unauthorized("Google token audience mismatch");
            }
            String issuer = claims.path("iss").asText();
            if (!VALID_ISSUERS.contains(issuer)) {
                throw ApiException.unauthorized("Google token issuer mismatch");
            }
            long expEpoch = claims.path("exp").asLong(0L);
            if (expEpoch <= Instant.now().getEpochSecond()) {
                throw ApiException.unauthorized("Google identity token has expired");
            }
            if (!"true".equalsIgnoreCase(claims.path("email_verified").asText())) {
                throw ApiException.unauthorized("Google account email must be verified");
            }

            String sub = claims.path("sub").asText();
            String email = claims.path("email").asText();
            if (!StringUtils.hasText(sub) || !StringUtils.hasText(email)) {
                throw ApiException.unauthorized("Google token missing required identity claims");
            }
            String normalizedEmail = email.trim().toLowerCase();
            String name = claims.path("name").asText("");
            String picture = claims.path("picture").asText("");

            return new GoogleIdentity(
                    sub,
                    normalizedEmail,
                    StringUtils.hasText(name) ? name.trim() : normalizedEmail,
                    StringUtils.hasText(picture) ? picture.trim() : null
            );
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Google token verification error: {}", ex.getMessage());
            throw ApiException.unauthorized("Unable to verify Google identity token");
        }
    }
}
