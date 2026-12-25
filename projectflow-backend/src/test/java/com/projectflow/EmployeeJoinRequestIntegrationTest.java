package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.auth.EmailVerificationToken;
import com.projectflow.auth.EmailVerificationTokenRepository;
import com.projectflow.common.Enums.AuthProvider;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.notification.EmailService;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EmployeeJoinRequestIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EmailVerificationTokenRepository verificationTokenRepository;
    @MockBean private EmailService emailService;

    private String issueVerificationToken(String email, UUID orgId) {
        User u = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        String raw = TokenHashUtil.generateSecureToken();
        String hash = TokenHashUtil.sha256(raw);
        Instant expires = Instant.now().plus(24, ChronoUnit.HOURS);
        verificationTokenRepository.save(EmailVerificationToken.builder()
                .userId(u.getId())
                .organizationId(orgId)
                .tokenHash(hash)
                .expiresAt(expires)
                .build());
        u.setEmailVerificationTokenHash(hash);
        u.setEmailVerificationExpiresAt(expires);
        userRepository.save(u);
        return raw;
    }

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
    void invitationSendsRoleEmailAndEmployeeCanBrowseAndRequestToJoinOrganization() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String adminEmail = "admin-jr-" + suf + "@acme.test";
        String password = "StrongPassword!2026";

        // 1. Register & activate Organization
        Map<String, Object> orgPayload = new HashMap<>();
        orgPayload.put("organizationName", "Nova JoinOrg " + suf);
        orgPayload.put("organizationType", "Software / SaaS");
        orgPayload.put("officialEmail", "official-jr-" + suf + "@acme.test");
        orgPayload.put("phoneNumber", "+1 555 010 3333");
        orgPayload.put("country", "India");
        orgPayload.put("state", "West Bengal");
        orgPayload.put("city", "Kolkata");
        orgPayload.put("businessAddress", "42 Park Street");
        orgPayload.put("adminFullName", "Org Admin JR");
        orgPayload.put("adminEmail", adminEmail);
        orgPayload.put("password", password);
        orgPayload.put("confirmPassword", password);

        MvcResult orgRes = mockMvc.perform(post("/auth/register/organization")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(orgPayload)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID orgId = UUID.fromString(objectMapper.readTree(orgRes.getResponse().getContentAsString())
                .path("data").path("organizationId").asText());

        String orgVerifyToken = issueVerificationToken(adminEmail, orgId);
        String adminToken = objectMapper.readTree(
                        mockMvc.perform(post("/auth/organization/verify-email")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(Map.of("token", orgVerifyToken))))
                                .andExpect(status().isOk())
                                .andReturn().getResponse().getContentAsString())
                .path("data").path("auth").path("accessToken").asText();

        // 2. Org Admin creates an invitation email specifically as PROJECT_MANAGER
        String invitedEmail = "pm-invite-" + suf + "@test.com";
        mockMvc.perform(post("/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", invitedEmail,
                                "invitationType", "USER",
                                "invitedRole", "PROJECT_MANAGER",
                                "department", "Delivery"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.emailSent").value(true))
                .andExpect(jsonPath("$.data.invitedRole").value("PROJECT_MANAGER"));

        verify(emailService, atLeastOnce()).sendOrganizationInvitationEmail(
                eq(invitedEmail), eq(invitedEmail), eq("Nova JoinOrg " + suf),
                eq("Project Manager"), eq("Delivery"), contains("/register?type=user&invite="), anyLong());

        // 3. Employee self-registers WITHOUT invitation token (no privileged role allowed)
        String empEmail = "emp-self-" + suf + "@test.com";
        Map<String, Object> empReg = new HashMap<>();
        empReg.put("fullName", "Self Employee");
        empReg.put("email", empEmail);
        empReg.put("role", "SUPER_ADMIN"); // must be ignored
        empReg.put("password", password);
        empReg.put("confirmPassword", password);

        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(empReg)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.user.role").value("EMPLOYEE"));

        String empVerify = issueVerificationToken(empEmail, null);
        mockMvc.perform(get("/auth/verify-email").param("token", empVerify))
                .andExpect(status().isOk());

        String empToken = login(empEmail, password);

        // 4. Employee browses ALL active organizations (safe projection - no officialEmail/phone)
        MvcResult orgListRes = mockMvc.perform(get("/employee/organizations")
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + orgId + "')].name").value("Nova JoinOrg " + suf))
                .andExpect(jsonPath("$.data[?(@.id=='" + orgId + "')].officialEmail").doesNotExist())
                .andReturn();

        // 5. Reject privileged join request roles (ORGANIZATION_ADMIN / CEO)
        mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "ORGANIZATION_ADMIN"
                        ))))
                .andExpect(status().isForbidden());

        // 6. Submit valid join request as PROJECT_MANAGER
        MvcResult jrRes = mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "PROJECT_MANAGER",
                                "message", "Ready to lead delivery projects."
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.requestedRole").value("PROJECT_MANAGER"))
                .andReturn();
        String jrId = objectMapper.readTree(jrRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Duplicate pending request rejected
        mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + empToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "EMPLOYEE"
                        ))))
                .andExpect(status().isConflict());

        // 7. Non-admin cannot view or approve org join requests
        mockMvc.perform(get("/organizations/" + orgId + "/join-requests")
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isForbidden());

        // 8. Org Admin lists and approves join request as PROJECT_MANAGER
        mockMvc.perform(get("/organizations/" + orgId + "/join-requests")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].userEmail").value(empEmail));

        mockMvc.perform(post("/organizations/" + orgId + "/join-requests/" + jrId + "/approve")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "approvedRole", "PROJECT_MANAGER",
                                "note", "Welcome to the PM team!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // Verify employee now sees membership in /organizations and email was sent
        mockMvc.perform(get("/organizations")
                        .header("Authorization", "Bearer " + empToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + orgId + "')].myRole").value("PROJECT_MANAGER"));

        verify(emailService, atLeastOnce()).sendJoinRequestDecisionEmail(
                eq(empEmail), eq("Self Employee"), eq("Nova JoinOrg " + suf),
                eq("Project Manager"), eq(true), eq("Welcome to the PM team!"), anyString());

        // 9. Second applicant requests EMPLOYEE, cannot request CEO directly; Super Admin views org detail
        String emp2Email = "ceo-candidate-" + suf + "@test.com";
        Map<String, Object> emp2Reg = new HashMap<>();
        emp2Reg.put("fullName", "Pranay CEO");
        emp2Reg.put("email", emp2Email);
        emp2Reg.put("password", password);
        emp2Reg.put("confirmPassword", password);
        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(emp2Reg)))
                .andExpect(status().isCreated());
        String emp2Verify = issueVerificationToken(emp2Email, null);
        mockMvc.perform(get("/auth/verify-email").param("token", emp2Verify))
                .andExpect(status().isOk());
        String emp2Token = login(emp2Email, password);

        // Applicant cannot self-request CEO
        mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + emp2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "CEO"
                        ))))
                .andExpect(status().isForbidden());

        MvcResult jr2Res = mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + emp2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "EMPLOYEE"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String jr2Id = objectMapper.readTree(jr2Res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Org Admin approves and assigns CEO role
        mockMvc.perform(post("/organizations/" + orgId + "/join-requests/" + jr2Id + "/approve")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approvedRole", "CEO"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // Non-Super Admin cannot access Super Admin org detail
        mockMvc.perform(get("/admin/super/organizations/" + orgId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Super Admin views full organization detail including assigned CEO and member count
        String saEmail = "sa-network-" + suf + "@test.com";
        userRepository.save(User.builder()
                .email(saEmail)
                .fullName("Platform Super Admin")
                .passwordHash(passwordEncoder.encode(password))
                .role(Role.SUPER_ADMIN)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(true)
                .build());
        String superAdminToken = login(saEmail, password);
        mockMvc.perform(get("/admin/super/organizations/" + orgId)
                        .header("Authorization", "Bearer " + superAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Nova JoinOrg " + suf))
                .andExpect(jsonPath("$.data.ceoName").value("Pranay CEO"))
                .andExpect(jsonPath("$.data.memberCount").value(3));

        // Newly assigned CEO can review join requests
        String ceoToken = login(emp2Email, password);
        mockMvc.perform(get("/organizations/" + orgId + "/join-requests")
                        .header("Authorization", "Bearer " + ceoToken))
                .andExpect(status().isOk());

        // Attempting to invite a second CEO in the same organization MUST be rejected (409 Conflict)
        mockMvc.perform(post("/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "second-ceo-" + suf + "@test.com",
                                "invitationType", "USER",
                                "invitedRole", "CEO"
                        ))))
                .andExpect(status().isConflict());

        // Third applicant requests & is approved as MARKETING_MANAGER (Client / Marketing Manager)
        String mmEmail = "marketing-" + suf + "@test.com";
        Map<String, Object> mmReg = new HashMap<>();
        mmReg.put("fullName", "Maya Marketing");
        mmReg.put("email", mmEmail);
        mmReg.put("password", password);
        mmReg.put("confirmPassword", password);
        mockMvc.perform(post("/auth/register/user")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(mmReg)))
                .andExpect(status().isCreated());
        String mmVerify = issueVerificationToken(mmEmail, null);
        mockMvc.perform(get("/auth/verify-email").param("token", mmVerify))
                .andExpect(status().isOk());
        String mmToken = login(mmEmail, password);

        MvcResult mmJrRes = mockMvc.perform(post("/employee/join-requests")
                        .header("Authorization", "Bearer " + mmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "organizationId", orgId,
                                "requestedRole", "MARKETING_MANAGER"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.requestedRole").value("MARKETING_MANAGER"))
                .andReturn();
        String mmJrId = objectMapper.readTree(mmJrRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Trying to approve a second CEO must return 409 Conflict
        mockMvc.perform(post("/organizations/" + orgId + "/join-requests/" + mmJrId + "/approve")
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approvedRole", "CEO"))))
                .andExpect(status().isConflict());

        // Approving as MARKETING_MANAGER succeeds and updates user role & Super Admin counts
        mockMvc.perform(post("/organizations/" + orgId + "/join-requests/" + mmJrId + "/approve")
                        .header("Authorization", "Bearer " + ceoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approvedRole", "MARKETING_MANAGER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mockMvc.perform(get("/admin/super/organizations/" + orgId)
                        .header("Authorization", "Bearer " + superAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ceosCount").value(1))
                .andExpect(jsonPath("$.data.marketingManagersCount").value(1))
                .andExpect(jsonPath("$.data.memberCount").value(4));
    }
}
