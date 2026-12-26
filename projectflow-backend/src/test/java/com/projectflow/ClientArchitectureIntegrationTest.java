package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.*;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ClientArchitectureIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationMemberRepository orgMemberRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private String bearer(User u) {
        return "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(u));
    }

    @Test
    void clientFirstTimeSuperAdminApprovalMultiOrgConnectionAndMonthlyReports() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String pass = "StrongClientPass!2026";

        User sa = userRepository.save(User.builder()
                .email("sa-arch-" + suf + "@test.com").fullName("Super Admin")
                .passwordHash(passwordEncoder.encode(pass)).role(Role.SUPER_ADMIN)
                .authProvider(AuthProvider.LOCAL).active(true).emailVerified(true).build());
        User orgAdmin = userRepository.save(User.builder()
                .email("oa-arch-" + suf + "@test.com").fullName("Org Admin")
                .passwordHash(passwordEncoder.encode(pass)).role(Role.ORGANIZATION_ADMIN)
                .authProvider(AuthProvider.LOCAL).active(true).emailVerified(true).build());
        Organization org = organizationRepository.save(Organization.builder()
                .name("Atlas Arch " + suf).slug("atlas-arch-" + suf)
                .verificationStatus(OrgVerificationStatus.ACTIVE).active(true).build());
        orgMemberRepository.save(OrganizationMember.builder()
                .organizationId(org.getId()).userId(orgAdmin.getId()).role(OrgRole.ORGANIZATION_ADMIN).build());

        // 1. Client self-registers -> ClientProfile starts as PENDING
        Map<String, Object> regPayload = new HashMap<>();
        regPayload.put("fullName", "Priya Arch");
        regPayload.put("companyName", "Northstar");
        regPayload.put("email", "priya-arch-" + suf + "@test.com");
        regPayload.put("country", "India");
        regPayload.put("password", pass);
        regPayload.put("confirmPassword", pass);
        mockMvc.perform(post("/auth/register/client")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regPayload)))
                .andExpect(status().isCreated());

        User client = userRepository.findByEmailIgnoreCase("priya-arch-" + suf + "@test.com").orElseThrow();
        client.setEmailVerified(true);
        userRepository.save(client);

        // 2. Unapproved client blocked from requesting org connection (403)
        mockMvc.perform(post("/client/connections")
                        .header("Authorization", bearer(client))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("organizationId", org.getId()))))
                .andExpect(status().isForbidden());

        // 3. Super Admin lists client approvals, non-Super Admin gets 403
        mockMvc.perform(get("/admin/super/client-approvals").header("Authorization", bearer(orgAdmin)))
                .andExpect(status().isForbidden());

        MvcResult listRes = mockMvc.perform(get("/admin/super/client-approvals").header("Authorization", bearer(sa)))
                .andExpect(status().isOk())
                .andReturn();
        String profileId = null;
        for (var n : objectMapper.readTree(listRes.getResponse().getContentAsString()).path("data")) {
            if (n.path("userId").asText().equals(client.getId().toString())) {
                profileId = n.path("id").asText();
            }
        }

        mockMvc.perform(post("/admin/super/client-approvals/" + profileId + "/approve")
                        .header("Authorization", bearer(sa))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("note", "Verified"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.approvalStatus").value("APPROVED"));

        // 4. Approved client connects to Org -> Org Admin approves connection
        MvcResult connRes = mockMvc.perform(post("/client/connections")
                        .header("Authorization", bearer(client))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("organizationId", org.getId(), "note", "Let's collaborate"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn();
        String accessId = objectMapper.readTree(connRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(patch("/organizations/" + org.getId() + "/clients/" + accessId)
                        .header("Authorization", bearer(orgAdmin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "APPROVED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // 5. Org Admin publishes Monthly Report for client's project -> Client sees it
        Project proj = projectRepository.save(Project.builder()
                .organizationId(org.getId()).clientUserId(client.getId())
                .name("Client Launch").code("CL-" + suf.substring(0, 4).toUpperCase())
                .status(ProjectStatus.IN_PROGRESS).priority(Priority.HIGH).progressPercent(65).build());

        mockMvc.perform(post("/organizations/" + org.getId() + "/projects/" + proj.getId() + "/monthly-reports")
                        .header("Authorization", bearer(orgAdmin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "reportMonth", "2026-12",
                                "title", "December Progress",
                                "summary", "Completed design and core APIs.",
                                "highlights", "Auth and dashboards live",
                                "nextSteps", "UAT sign-off"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.reportMonth").value("2026-12"));

        mockMvc.perform(get("/client/monthly-reports").header("Authorization", bearer(client)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].title").value("December Progress"));
    }
}
