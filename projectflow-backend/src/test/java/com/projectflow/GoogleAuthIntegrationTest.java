package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.auth.GoogleTokenVerifier;
import com.projectflow.auth.GoogleTokenVerifier.GoogleIdentity;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GoogleAuthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private AppProperties appProperties;

    @MockitoBean
    private GoogleTokenVerifier googleTokenVerifier;

    @Test
    void googleConfigReflectsConfiguredClientId() throws Exception {
        String prev = appProperties.getGoogle().getClientId();
        try {
            appProperties.getGoogle().setClientId("");
            mockMvc.perform(get("/auth/google/config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.enabled").value(false))
                    .andExpect(jsonPath("$.data.clientId").value(""));

            appProperties.getGoogle().setClientId("12345.apps.googleusercontent.com");
            mockMvc.perform(get("/auth/google/config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.enabled").value(true))
                    .andExpect(jsonPath("$.data.clientId").value("12345.apps.googleusercontent.com"));
        } finally {
            appProperties.getGoogle().setClientId(prev);
        }
    }

    @Test
    void googleAuthCreatesUserReusesAccountAndPreventsLocalEmailCollision() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String googleEmail = "guser-" + suffix + "@gmail.com";
        String sub = "google-sub-" + suffix;

        when(googleTokenVerifier.verify("valid-id-token")).thenReturn(
                new GoogleIdentity(sub, googleEmail, "Google User", "https://example.com/avatar.png"));

        // 1. First Google sign-in creates EMPLOYEE account with GOOGLE provider and sets HttpOnly cookie
        MvcResult first = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "valid-id-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.user.role").value("EMPLOYEE"))
                .andExpect(jsonPath("$.data.user.emailVerified").value(true))
                .andExpect(jsonPath("$.data.user.email").value(googleEmail))
                .andReturn();

        assertThat(first.getResponse().getHeader("Set-Cookie"))
                .contains("pf_refresh_token=")
                .contains("HttpOnly");
        String firstUserId = objectMapper.readTree(first.getResponse().getContentAsString())
                .path("data").path("user").path("id").asText();

        // 2. Subsequent Google sign-in returns the exact same user account
        MvcResult second = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "valid-id-token"))))
                .andExpect(status().isOk())
                .andReturn();
        String secondUserId = objectMapper.readTree(second.getResponse().getContentAsString())
                .path("data").path("user").path("id").asText();
        assertThat(secondUserId).isEqualTo(firstUserId);

        // 3. Invalid token returns 401
        when(googleTokenVerifier.verify("bad-token"))
                .thenThrow(ApiException.unauthorized("Invalid Google identity token"));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "bad-token"))))
                .andExpect(status().isUnauthorized());

        // 4. Existing LOCAL password account MUST NOT be silently linked by matching email
        String localEmail = "local-" + suffix + "@acme.test";
        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Local User",
                                "email", localEmail,
                                "password", "StrongLocalPass!2026"))))
                .andExpect(status().isCreated());

        when(googleTokenVerifier.verify("collision-token")).thenReturn(
                new GoogleIdentity("google-sub-other-" + suffix, localEmail, "Collision", null));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", "collision-token"))))
                .andExpect(status().isConflict());

        // 5. Client Google sign-up creates CLIENT account
        String clientEmail = "gclient-" + suffix + "@gmail.com";
        when(googleTokenVerifier.verify("client-id-token")).thenReturn(
                new GoogleIdentity("google-client-" + suffix, clientEmail, "Google Client", null));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "idToken", "client-id-token",
                                "accountType", "CLIENT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.role").value("CLIENT"));

        // 6. Privileged roles forbidden via Google sign-up
        String adminEmail = "gadmin-" + suffix + "@gmail.com";
        when(googleTokenVerifier.verify("admin-id-token")).thenReturn(
                new GoogleIdentity("google-admin-" + suffix, adminEmail, "Blocked Admin", null));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "idToken", "admin-id-token",
                                "accountType", "ORGANIZATION_ADMIN"))))
                .andExpect(status().isForbidden());
    }
}
