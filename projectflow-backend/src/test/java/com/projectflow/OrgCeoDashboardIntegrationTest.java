package com.projectflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.auth.EmailVerificationToken;
import com.projectflow.auth.EmailVerificationTokenRepository;
import com.projectflow.common.TokenHashUtil;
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
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OrgCeoDashboardIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private EmailVerificationTokenRepository verificationTokenRepository;

    private record OrgSession(UUID orgId, String adminToken, UUID adminUserId) {}

    private OrgSession createVerifiedOrg(String suffix) throws Exception {
        String adminEmail = "orgadmin-" + suffix + "@acme.test";
        Map<String, Object> payload = new HashMap<>();
        payload.put("organizationName", "Acme Dash " + suffix);
        payload.put("organizationType", "Software / SaaS");
        payload.put("officialEmail", "office-" + suffix + "@acme.test");
        payload.put("phoneNumber", "+1 555 010 9900");
        payload.put("country", "India");
        payload.put("state", "West Bengal");
        payload.put("city", "Kolkata");
        payload.put("businessAddress", "123 Tech Park");
        payload.put("adminFullName", "Admin " + suffix);
        payload.put("adminEmail", adminEmail);
        payload.put("password", "VeryStrongPassphrase!2026");
        payload.put("confirmPassword", "VeryStrongPassphrase!2026");

        MvcResult reg = mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID orgId = UUID.fromString(objectMapper.readTree(reg.getResponse().getContentAsString())
                .path("data").path("organizationId").asText());

        User admin = userRepository.findByEmailIgnoreCase(adminEmail).orElseThrow();
        String raw = TokenHashUtil.generateSecureToken();
        verificationTokenRepository.save(EmailVerificationToken.builder()
                .userId(admin.getId())
                .organizationId(orgId)
                .tokenHash(TokenHashUtil.sha256(raw))
                .expiresAt(Instant.now().plus(24, ChronoUnit.HOURS))
                .build());

        MvcResult verify = mockMvc.perform(post("/auth/organization/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", raw))))
                .andExpect(status().isOk())
                .andReturn();
        String token = objectMapper.readTree(verify.getResponse().getContentAsString())
                .path("data").path("auth").path("accessToken").asText();
        return new OrgSession(orgId, token, admin.getId());
    }

    @Test
    void orgAdminCeoPermissionsCrudLastAdminAndCrossOrgIsolation() throws Exception {
        String sufA = UUID.randomUUID().toString().substring(0, 8);
        String sufB = UUID.randomUUID().toString().substring(0, 8);
        OrgSession orgA = createVerifiedOrg(sufA);
        OrgSession orgB = createVerifiedOrg(sufB);

        // 1. ORG_ADMIN permissions include management codes
        JsonNode adminPerms = objectMapper.readTree(
                mockMvc.perform(get("/organizations/" + orgA.orgId() + "/permissions/me")
                                .header("Authorization", "Bearer " + orgA.adminToken()))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()).path("data").path("permissions");
        List<String> adminPermList = new ArrayList<>();
        adminPerms.forEach(n -> adminPermList.add(n.asText()));
        assertThat(adminPermList).contains("organization.settings.manage", "department.manage", "employee.invite");

        // 2. ORG_ADMIN creates department, updates it, creates announcement, updates settings
        String deptId = objectMapper.readTree(
                        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/departments")
                                        .header("Authorization", "Bearer " + orgA.adminToken())
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "Engineering",
                                                "description", "Core product engineering",
                                                "leadUserId", orgA.adminUserId().toString()))))
                                .andExpect(status().isCreated())
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(put("/departments/" + deptId)
                        .header("Authorization", "Bearer " + orgA.adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Platform Engineering",
                                "description", "Updated description"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Platform Engineering"));

        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/announcements")
                        .header("Authorization", "Bearer " + orgA.adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Q1 Kickoff",
                                "content", "Welcome to the quarter!",
                                "audience", "ALL"))))
                .andExpect(status().isCreated());

        mockMvc.perform(put("/organizations/" + orgA.orgId())
                        .header("Authorization", "Bearer " + orgA.adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Acme Dash " + sufA,
                                "description", "Updated profile",
                                "timezone", "Asia/Kolkata"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.timezone").value("Asia/Kolkata"));

        // 3. Last-admin protection prevents demoting or removing sole ORGANIZATION_ADMIN
        mockMvc.perform(patch("/organizations/" + orgA.orgId() + "/members/" + orgA.adminUserId())
                        .header("Authorization", "Bearer " + orgA.adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("role", "EMPLOYEE"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/organizations/" + orgA.orgId() + "/members/" + orgA.adminUserId())
                        .header("Authorization", "Bearer " + orgA.adminToken()))
                .andExpect(status().isBadRequest());

        // 4. Invite and register CEO for Org A
        String ceoEmail = "ceo-" + sufA + "@acme.test";
        String ceoInviteCode = objectMapper.readTree(
                        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/invitations")
                                        .header("Authorization", "Bearer " + orgA.adminToken())
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of(
                                                "email", ceoEmail,
                                                "invitationType", "USER",
                                                "invitedRole", "CEO"))))
                                .andExpect(status().isCreated())
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("invitationCode").asText();

        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Chief Exec",
                                "email", ceoEmail,
                                "invitationToken", ceoInviteCode,
                                "password", "CeoStrongPassphrase!2026",
                                "confirmPassword", "CeoStrongPassphrase!2026"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.user.role").value("CEO"));

        String ceoToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of(
                                                "email", ceoEmail,
                                                "password", "CeoStrongPassphrase!2026"))))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("accessToken").asText();

        // 5. CEO permissions are read-oriented (NO mutation codes)
        JsonNode ceoPerms = objectMapper.readTree(
                mockMvc.perform(get("/organizations/" + orgA.orgId() + "/permissions/me")
                                .header("Authorization", "Bearer " + ceoToken))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()).path("data").path("permissions");
        List<String> ceoPermList = new ArrayList<>();
        ceoPerms.forEach(n -> ceoPermList.add(n.asText()));
        assertThat(ceoPermList).contains("organization.view", "report.organization.view", "audit.view");
        assertThat(ceoPermList).doesNotContain("organization.settings.manage", "department.manage", "employee.invite", "client.manage", "role.manage");

        // 6. CEO CAN read overview, legacy /admin/org dashboard, audit logs, departments, announcements, clients
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/overview").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.effectiveRole").value("CEO"))
                .andExpect(jsonPath("$.data.totalDepartments").value(1));
        mockMvc.perform(get("/admin/org/" + orgA.orgId() + "/dashboard").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/admin/org/" + orgA.orgId() + "/audit-logs").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/departments").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/announcements").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/clients").header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());

        // 7. CEO CANNOT mutate org settings, departments, invitations, or announcements
        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/departments")
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "Blocked Dept"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/organizations/" + orgA.orgId())
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "Hijacked"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/invitations")
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "invitationType", "USER",
                                "invitedRole", "EMPLOYEE"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/organizations/" + orgA.orgId() + "/announcements")
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "No", "content", "No"))))
                .andExpect(status().isForbidden());

        // 8. Cross-org isolation: Org B Admin denied on Org A
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/overview").header("Authorization", "Bearer " + orgB.adminToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/departments").header("Authorization", "Bearer " + orgB.adminToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin/org/" + orgA.orgId() + "/audit-logs").header("Authorization", "Bearer " + orgB.adminToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/organizations/" + orgA.orgId() + "/permissions/me").header("Authorization", "Bearer " + orgB.adminToken()))
                .andExpect(status().isForbidden());

        // 9. ORG_ADMIN cannot access platform SUPER_ADMIN routes
        mockMvc.perform(get("/admin/super/dashboard").header("Authorization", "Bearer " + orgA.adminToken()))
                .andExpect(status().isForbidden());
    }
}
