package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.AuthProvider;
import com.projectflow.common.Enums.Role;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SuperAdminIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("accessToken").asText();
    }

    @Test
    void superAdminEndpointsEnforceRoleAndExposeNoSecrets() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String password = "SuperStrongPassword!2026";

        String saEmail = "super-" + suf + "@projectflow.test";
        User superAdmin = userRepository.save(User.builder()
                .email(saEmail)
                .fullName("Platform Super Admin")
                .passwordHash(passwordEncoder.encode(password))
                .role(Role.SUPER_ADMIN)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(true)
                .build());
        String saToken = login(saEmail, password);

        String empEmail = "emp-sa-" + suf + "@test.com";
        User emp = userRepository.save(User.builder()
                .email(empEmail)
                .fullName("Regular Employee")
                .passwordHash(passwordEncoder.encode(password))
                .role(Role.EMPLOYEE)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(true)
                .build());
        String empToken = login(empEmail, password);

        // Non-Super Admin rejected across all Super Admin APIs
        mockMvc.perform(get("/admin/super/analytics").header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin/super/organization-requests").header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin/super/projects").header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin/super/settings").header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin/super/users/" + emp.getId()).header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());

        // Pending organization registration appears in organization-requests
        Map<String, Object> orgPayload = new HashMap<>();
        orgPayload.put("organizationName", "PendingOrg " + suf);
        orgPayload.put("organizationType", "Software / SaaS");
        orgPayload.put("officialEmail", "pending-" + suf + "@org.test");
        orgPayload.put("phoneNumber", "+1 555 010 1111");
        orgPayload.put("country", "India");
        orgPayload.put("state", "West Bengal");
        orgPayload.put("city", "Kolkata");
        orgPayload.put("businessAddress", "101 Tower");
        orgPayload.put("adminFullName", "Pending Admin");
        orgPayload.put("adminEmail", "padmin-" + suf + "@org.test");
        orgPayload.put("password", password);
        orgPayload.put("confirmPassword", password);

        MvcResult orgRes = mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(orgPayload)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID orgId = UUID.fromString(objectMapper.readTree(orgRes.getResponse().getContentAsString())
                .path("data").path("organizationId").asText());

        // Super Admin lists org requests & approves without granting SUPER_ADMIN
        mockMvc.perform(get("/admin/super/organization-requests")
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + orgId + "')].verificationStatus").value("PENDING_VERIFICATION"));

        mockMvc.perform(post("/admin/super/organization-requests/" + orgId + "/approve")
                        .header("Authorization", "Bearer " + saToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("note", "Verified company"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verificationStatus").value("ACTIVE"));

        // Verify applicant did NOT receive SUPER_ADMIN
        User applicant = userRepository.findByEmailIgnoreCase("padmin-" + suf + "@org.test").orElseThrow();
        assertThat(applicant.getRole()).isEqualTo(Role.ORGANIZATION_ADMIN);

        // Full 8-tab org detail
        mockMvc.perform(get("/admin/super/organizations/" + orgId)
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("PendingOrg " + suf))
                .andExpect(jsonPath("$.data.members").isArray())
                .andExpect(jsonPath("$.data.clients").isArray())
                .andExpect(jsonPath("$.data.activityLogs").isArray());

        // Analytics, projects, safe user profile
        mockMvc.perform(get("/admin/super/analytics").header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.monthlyGrowth").isArray());
        mockMvc.perform(get("/admin/super/projects").header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk());

        String userBody = mockMvc.perform(get("/admin/super/users/" + emp.getId())
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(userBody).doesNotContain("passwordHash").doesNotContain("passwordResetTokenHash");

        // Clear audit logs: forbidden for non-Super Admin when maintenance mode is off
        mockMvc.perform(delete("/admin/super/audit-logs")
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());

        // System settings update & no secrets leaked
        String settingsBody = mockMvc.perform(patch("/admin/super/settings")
                        .header("Authorization", "Bearer " + saToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maintenanceMode", true,
                                "allowPublicRegistration", true,
                                "requireEmailVerification", true,
                                "platformSupportEmail", "help@projectflow.test"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(true))
                .andExpect(jsonPath("$.data.platformSupportEmail").value("help@projectflow.test"))
                .andReturn().getResponse().getContentAsString();
        assertThat(settingsBody).doesNotContain("apiKey").doesNotContain("secret");

        // During maintenance mode, non-Super Admin gets 503, Super Admin retains full access
        mockMvc.perform(delete("/admin/super/audit-logs")
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isServiceUnavailable());

        // Restore maintenance mode off before finishing
        mockMvc.perform(patch("/admin/super/settings")
                        .header("Authorization", "Bearer " + saToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maintenanceMode", false,
                                "allowPublicRegistration", true,
                                "requireEmailVerification", true,
                                "platformSupportEmail", "help@projectflow.test"
                        ))))
                .andExpect(status().isOk());

        // Delete user: forbidden for non-Super Admin, cannot delete self, succeeds for regular user
        User deletable = userRepository.save(User.builder()
                .email("del-" + UUID.randomUUID().toString().substring(0, 8) + "@test.com")
                .fullName("Temp User")
                .passwordHash(passwordEncoder.encode("StrongPass!2026"))
                .role(Role.EMPLOYEE)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(true)
                .build());
        mockMvc.perform(delete("/admin/super/users/" + deletable.getId())
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/admin/super/users/" + superAdmin.getId())
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(delete("/admin/super/users/" + deletable.getId())
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk());
        assertThat(userRepository.findById(deletable.getId())).isEmpty();

        mockMvc.perform(delete("/admin/super/audit-logs")
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deletedCount").isNumber());

        mockMvc.perform(get("/admin/super/audit-logs")
                        .header("Authorization", "Bearer " + saToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content.length()").value(1))
                .andExpect(jsonPath("$.data.content[0].action").value("ADMIN_AUDIT_LOGS_CLEARED"));
    }
}
