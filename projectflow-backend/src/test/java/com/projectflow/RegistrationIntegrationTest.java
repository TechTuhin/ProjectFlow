package com.projectflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.auth.EmailVerificationToken;
import com.projectflow.auth.EmailVerificationTokenRepository;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.organization.OrganizationInvitation;
import com.projectflow.organization.OrganizationInvitationRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RegistrationIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private EmailVerificationTokenRepository verificationTokenRepository;
    @Autowired private OrganizationInvitationRepository invitationRepository;

    private Map<String, Object> orgPayload(String suffix) {
        Map<String, Object> m = new HashMap<>();
        m.put("organizationName", "Acme Org " + suffix);
        m.put("organizationType", "Software / SaaS");
        m.put("officialEmail", "office-" + suffix + "@acme.test");
        m.put("phoneNumber", "+1 555 010 9900");
        m.put("country", "India");
        m.put("state", "West Bengal");
        m.put("city", "Kolkata");
        m.put("businessAddress", "123 Tech Park");
        m.put("website", "https://acme.test");
        m.put("adminFullName", "Admin " + suffix);
        m.put("adminEmail", "admin-" + suffix + "@acme.test");
        m.put("password", "VeryStrongPassphrase!2026");
        m.put("confirmPassword", "VeryStrongPassphrase!2026");
        return m;
    }

    private String issueRawVerificationToken(String userEmail, UUID orgId) {
        User user = userRepository.findByEmailIgnoreCase(userEmail).orElseThrow();
        String raw = TokenHashUtil.generateSecureToken();
        verificationTokenRepository.save(EmailVerificationToken.builder()
                .userId(user.getId())
                .organizationId(orgId)
                .tokenHash(TokenHashUtil.sha256(raw))
                .expiresAt(Instant.now().plus(24, ChronoUnit.HOURS))
                .build());
        return raw;
    }

    @Test
    void organizationRegistrationDuplicatesVerificationAndSingleUseToken() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> payload = orgPayload(suffix);

        MvcResult regRes = mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.emailVerificationRequired").value(true))
                .andExpect(jsonPath("$.data.organizationStatus").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.data.user.role").value("ORGANIZATION_ADMIN"))
                .andExpect(jsonPath("$.data.auth").doesNotExist())
                .andReturn();

        UUID orgId = UUID.fromString(objectMapper.readTree(regRes.getResponse().getContentAsString())
                .path("data").path("organizationId").asText());

        // Duplicate official org email
        Map<String, Object> dupOrg = orgPayload(suffix + "b");
        dupOrg.put("officialEmail", payload.get("officialEmail"));
        mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dupOrg)))
                .andExpect(status().isConflict());

        // Duplicate admin email
        Map<String, Object> dupEmail = orgPayload(suffix + "c");
        dupEmail.put("adminEmail", payload.get("adminEmail"));
        mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dupEmail)))
                .andExpect(status().isConflict());

        // Unverified organization admin cannot sign in before email confirmation
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", payload.get("adminEmail"),
                                "password", payload.get("password")
                        ))))
                .andExpect(status().isForbidden());

        // Verify email activates org and sets HttpOnly cookie
        String rawToken = issueRawVerificationToken((String) payload.get("adminEmail"), orgId);
        MvcResult verifyRes = mockMvc.perform(post("/auth/organization/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", rawToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.organizationStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.data.auth.accessToken").isNotEmpty())
                .andReturn();

        // After confirmation, organization admin can sign in cleanly
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", payload.get("adminEmail"),
                                "password", payload.get("password")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty());

        String setCookie = verifyRes.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).contains("pf_refresh_token=").contains("HttpOnly");

        // Reusing verification token must fail
        mockMvc.perform(post("/auth/organization/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", rawToken))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void passwordPolicyValidationRejectsShortWeakAndMismatch() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        Map<String, Object> tooShort = orgPayload(suffix + "s");
        tooShort.put("password", "Short1!");
        tooShort.put("confirmPassword", "Short1!");
        mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tooShort)))
                .andExpect(status().isBadRequest());

        Map<String, Object> mismatch = orgPayload(suffix + "m");
        mismatch.put("confirmPassword", "DifferentPassphrase!2026");
        mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(mismatch)))
                .andExpect(status().isBadRequest());

        Map<String, Object> weak = orgPayload(suffix + "w");
        weak.put("password", "password1234");
        weak.put("confirmPassword", "password1234");
        mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(weak)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void userInvitationLifecycleAndStrictRoleEnforcement() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> org = orgPayload(suffix);
        MvcResult orgRes = mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(org)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID orgId = UUID.fromString(objectMapper.readTree(orgRes.getResponse().getContentAsString())
                .path("data").path("organizationId").asText());
        String rawVerify = issueRawVerificationToken((String) org.get("adminEmail"), orgId);
        String adminToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/organization/verify-email")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("token", rawVerify))))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("auth").path("accessToken").asText();

        // SUPER_ADMIN invitation forbidden
        mockMvc.perform(post("/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "invitationType", "USER",
                                "invitedRole", "SUPER_ADMIN"
                        ))))
                .andExpect(status().isForbidden());

        // Create valid EMPLOYEE invitation
        String invitedEmail = "emp-" + suffix + "@acme.test";
        MvcResult invRes = mockMvc.perform(post("/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", invitedEmail,
                                "invitationType", "USER",
                                "invitedRole", "EMPLOYEE",
                                "department", "Engineering"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String invCode = objectMapper.readTree(invRes.getResponse().getContentAsString())
                .path("data").path("invitationCode").asText();

        // Preview valid invitation
        mockMvc.perform(get("/auth/invitations/preview").param("token", invCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.organizationName").value("Acme Org " + suffix))
                .andExpect(jsonPath("$.data.invitedRole").value("EMPLOYEE"));

        // Invalid invitation rejected
        mockMvc.perform(get("/auth/invitations/preview").param("token", "not-a-valid-token"))
                .andExpect(status().isBadRequest());

        // Register user with valid invitation (role strictly forced to EMPLOYEE even if caller sends extra field)
        Map<String, Object> userReg = new HashMap<>();
        userReg.put("fullName", "Invited Employee");
        userReg.put("email", invitedEmail);
        userReg.put("invitationToken", invCode);
        userReg.put("role", "SUPER_ADMIN");
        userReg.put("password", "EmployeePassphrase!2026");
        userReg.put("confirmPassword", "EmployeePassphrase!2026");

        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(userReg)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.user.role").value("EMPLOYEE"))
                .andExpect(jsonPath("$.data.emailVerificationRequired").value(true));

        // Reusing invitation must fail
        Map<String, Object> reuseReg = new HashMap<>(userReg);
        reuseReg.put("email", "other-" + suffix + "@acme.test");
        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reuseReg)))
                .andExpect(status().isBadRequest());

        // Expired invitation rejected
        String expRaw = TokenHashUtil.generateSecureToken();
        invitationRepository.save(OrganizationInvitation.builder()
                .organizationId(orgId)
                .invitationType(com.projectflow.common.Enums.InvitationType.USER)
                .invitedRole(com.projectflow.common.Enums.Role.EMPLOYEE)
                .tokenHash(TokenHashUtil.sha256(expRaw))
                .expiresAt(Instant.now().minus(1, ChronoUnit.HOURS))
                .build());
        mockMvc.perform(get("/auth/invitations/preview").param("token", expRaw))
                .andExpect(status().isBadRequest());
    }

    @Test
    void clientApprovalAndProjectLevelAndCrossOrgIsolation() throws Exception {
        // Org A
        String sufA = UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> orgA = orgPayload(sufA);
        UUID orgAId = UUID.fromString(objectMapper.readTree(
                        mockMvc.perform(post("/auth/register/organization")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(orgA)))
                                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .path("data").path("organizationId").asText());
        String tokVerifyA = issueRawVerificationToken((String) orgA.get("adminEmail"), orgAId);
        String adminAToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/organization/verify-email")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("token", tokVerifyA))))
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("auth").path("accessToken").asText();

        // Org B
        String sufB = UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> orgB = orgPayload(sufB);
        UUID orgBId = UUID.fromString(objectMapper.readTree(
                        mockMvc.perform(post("/auth/register/organization")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(orgB)))
                                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .path("data").path("organizationId").asText());
        String tokVerifyB = issueRawVerificationToken((String) orgB.get("adminEmail"), orgBId);
        String adminBToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/organization/verify-email")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("token", tokVerifyB))))
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("auth").path("accessToken").asText();

        // Create two projects in Org A
        String sharedProjectId = objectMapper.readTree(
                        mockMvc.perform(post("/organizations/" + orgAId + "/projects")
                                        .header("Authorization", "Bearer " + adminAToken)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("name", "Client Shared", "code", "CSH"))))
                                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .path("data").path("id").asText();
        String secretProjectId = objectMapper.readTree(
                        mockMvc.perform(post("/organizations/" + orgAId + "/projects")
                                        .header("Authorization", "Bearer " + adminAToken)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("name", "Internal Only", "code", "INT"))))
                                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Cross-org isolation: Admin B cannot view Org A project
        mockMvc.perform(get("/projects/" + secretProjectId)
                        .header("Authorization", "Bearer " + adminBToken))
                .andExpect(status().isForbidden());

        // Client registration without invitation
        String clientEmail = "client-" + sufA + "@external.test";
        Map<String, Object> clientReg = new HashMap<>();
        clientReg.put("fullName", "External Client");
        clientReg.put("companyName", "Northstar");
        clientReg.put("email", clientEmail);
        clientReg.put("country", "India");
        clientReg.put("password", "ClientPassphrase!2026");
        clientReg.put("confirmPassword", "ClientPassphrase!2026");

        String clientUserId = objectMapper.readTree(
                        mockMvc.perform(post("/auth/register/client")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(clientReg)))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.data.user.role").value("CLIENT"))
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("user").path("id").asText();

        // Login as client
        String clientToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of(
                                                "email", clientEmail,
                                                "password", "ClientPassphrase!2026"))))
                                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
                .path("data").path("accessToken").asText();

        // Unapproved client denied project access
        mockMvc.perform(get("/projects/" + sharedProjectId)
                        .header("Authorization", "Bearer " + clientToken))
                .andExpect(status().isForbidden());

        // Client requests org access -> PENDING
        String accessId = objectMapper.readTree(
                        mockMvc.perform(post("/auth/client/request-organization-access")
                                        .header("Authorization", "Bearer " + clientToken)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of(
                                                "organizationId", orgAId.toString(),
                                                "note", "Need access to Client Shared project"))))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.data.status").value("PENDING"))
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Admin approves client access
        mockMvc.perform(patch("/organizations/" + orgAId + "/clients/" + accessId)
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "APPROVED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // Approved client STILL cannot access unshared internal project
        mockMvc.perform(get("/projects/" + secretProjectId)
                        .header("Authorization", "Bearer " + clientToken))
                .andExpect(status().isForbidden());

        // Admin explicitly adds client to shared project
        mockMvc.perform(post("/projects/" + sharedProjectId + "/members")
                        .header("Authorization", "Bearer " + adminAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", clientUserId,
                                "role", "CLIENT"))))
                .andExpect(status().isOk());

        // Client can now view shared project only
        mockMvc.perform(get("/projects/" + sharedProjectId)
                        .header("Authorization", "Bearer " + clientToken))
                .andExpect(status().isOk());

        // And listProjects returns only 1 shared project
        JsonNode listJson = objectMapper.readTree(
                mockMvc.perform(get("/organizations/" + orgAId + "/projects")
                                .header("Authorization", "Bearer " + clientToken))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString());
        assertThat(listJson.path("data").path("content")).hasSize(1);
        assertThat(listJson.path("data").path("content").get(0).path("id").asText()).isEqualTo(sharedProjectId);
    }

    @Test
    void refreshTokenRotationAndReuseRevokesFamily() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String email = "rot-" + suf + "@acme.test";
        MvcResult reg = mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Rot Tester",
                                "email", email,
                                "password", "RotationPassphrase!2026"))))
                .andExpect(status().isCreated())
                .andReturn();
        String rt1 = objectMapper.readTree(reg.getResponse().getContentAsString())
                .path("data").path("refreshToken").asText();

        // First rotation succeeds -> issues rt2
        MvcResult rot = mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", rt1))))
                .andExpect(status().isOk())
                .andReturn();
        String rt2 = objectMapper.readTree(rot.getResponse().getContentAsString())
                .path("data").path("refreshToken").asText();

        // Reusing rt1 fails and revokes family
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", rt1))))
                .andExpect(status().isUnauthorized());

        // rt2 from same family is now revoked too
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", rt2))))
                .andExpect(status().isUnauthorized());
    }
}
