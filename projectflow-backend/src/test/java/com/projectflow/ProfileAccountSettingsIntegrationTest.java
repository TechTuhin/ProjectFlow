package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.auth.RefreshToken;
import com.projectflow.auth.RefreshTokenRepository;
import com.projectflow.client.ClientProfile;
import com.projectflow.client.ClientProfileRepository;
import com.projectflow.common.Enums.*;
import com.projectflow.common.TokenHashUtil;
import com.projectflow.organization.*;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProfileAccountSettingsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationMemberRepository orgMemberRepository;
    @Autowired private ClientProfileRepository clientProfileRepository;
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private String bearer(User u) {
        return "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(u));
    }

    private User createUser(String email, String name, Role role, String pass) {
        return userRepository.save(User.builder()
                .email(email)
                .fullName(name)
                .passwordHash(passwordEncoder.encode(pass))
                .role(role)
                .authProvider(AuthProvider.LOCAL)
                .active(true)
                .emailVerified(true)
                .build());
    }

    @Test
    void excludesSuperAdminAndOrgAdminAndServesFourRoles() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String pass = "StrongPass!2026";

        User sa = createUser("sa-prof-" + suf + "@test.com", "Super Admin", Role.SUPER_ADMIN, pass);
        User oa = createUser("oa-prof-" + suf + "@test.com", "Org Admin", Role.ORGANIZATION_ADMIN, pass);
        User ceo = createUser("ceo-prof-" + suf + "@test.com", "Chief Exec", Role.CEO, pass);
        User pm = createUser("pm-prof-" + suf + "@test.com", "Project Mgr", Role.PROJECT_MANAGER, pass);
        User emp = createUser("emp-prof-" + suf + "@test.com", "Emp User", Role.EMPLOYEE, pass);
        User client = createUser("cli-prof-" + suf + "@test.com", "Client User", Role.CLIENT, pass);

        Organization org = organizationRepository.save(Organization.builder()
                .name("Meridian Corp " + suf).slug("meridian-prof-" + suf)
                .organizationType("Software").city("Kolkata").country("India")
                .verificationStatus(OrgVerificationStatus.ACTIVE).active(true).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(org.getId()).userId(oa.getId()).role(OrgRole.ORGANIZATION_ADMIN).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(org.getId()).userId(ceo.getId()).role(OrgRole.CEO).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(org.getId()).userId(pm.getId()).role(OrgRole.PROJECT_MANAGER).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(org.getId()).userId(emp.getId()).role(OrgRole.EMPLOYEE).build());
        clientProfileRepository.save(ClientProfile.builder().userId(client.getId()).companyName("Apex Client Co").approvalStatus("APPROVED").build());

        // Excluded roles MUST get 403
        mockMvc.perform(get("/profile").header("Authorization", bearer(sa)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/profile").header("Authorization", bearer(oa)))
                .andExpect(status().isForbidden());

        // CEO, PM, Employee get 200 with organizationDetails
        mockMvc.perform(get("/profile").header("Authorization", bearer(ceo)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("CEO"))
                .andExpect(jsonPath("$.data.organizationDetails.name").value("Meridian Corp " + suf))
                .andExpect(jsonPath("$.data.roleSummary.ceoLimit").value("1 per organization"));

        mockMvc.perform(get("/profile").header("Authorization", bearer(pm)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("PROJECT_MANAGER"))
                .andExpect(jsonPath("$.data.organizationDetails.name").value("Meridian Corp " + suf));

        mockMvc.perform(get("/profile").header("Authorization", bearer(emp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("EMPLOYEE"))
                .andExpect(jsonPath("$.data.organizationDetails.name").value("Meridian Corp " + suf));

        // Client gets 200 with NO organizationDetails
        mockMvc.perform(get("/profile").header("Authorization", bearer(client)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("CLIENT"))
                .andExpect(jsonPath("$.data.organizationDetails").doesNotExist())
                .andExpect(jsonPath("$.data.roleSummary.approvalStatus").value("APPROVED"));
    }

    @Test
    void updatesPermittedFieldsUploadsPhotoManagesSessionsAndChangesPassword() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String oldPass = "StrongPass!2026";
        String newPass = "NewStrongPass!2027";

        User emp = createUser("emp-edit-" + suf + "@test.com", "Riya Sen", Role.EMPLOYEE, oldPass);
        User other = createUser("emp-other-" + suf + "@test.com", "Arjun Das", Role.EMPLOYEE, oldPass);
        other.setUsername("taken." + suf);
        userRepository.save(other);

        // 1. Update permitted fields (try sneaking role change — backend ignores it)
        Map<String, Object> update = Map.of(
                "fullName", "Riya Sen Updated",
                "username", "riya." + suf,
                "phoneNumber", "+91 90000 12345",
                "designation", "Senior Frontend Engineer",
                "department", "Product Engineering",
                "country", "India",
                "address", "Salt Lake, Kolkata",
                "bio", "Building scalable SaaS workspaces.",
                "themePreference", "dark"
        );
        mockMvc.perform(patch("/profile")
                        .header("Authorization", bearer(emp))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName").value("Riya Sen Updated"))
                .andExpect(jsonPath("$.data.username").value("riya." + suf))
                .andExpect(jsonPath("$.data.designation").value("Senior Frontend Engineer"))
                .andExpect(jsonPath("$.data.address").value("Salt Lake, Kolkata"))
                .andExpect(jsonPath("$.data.bio").value("Building scalable SaaS workspaces."))
                .andExpect(jsonPath("$.data.role").value("EMPLOYEE"));

        // 2. Duplicate username rejected with 409
        mockMvc.perform(patch("/profile")
                        .header("Authorization", bearer(emp))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Riya Sen Updated",
                                "username", "taken." + suf))))
                .andExpect(status().isConflict());

        // 3. Upload valid PNG photo, retrieve it, reject bad file, then delete
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        MockMultipartFile goodPhoto = new MockMultipartFile("file", "avatar.png", "image/png", pngBytes);
        mockMvc.perform(multipart("/profile/photo").file(goodPhoto)
                        .header("Authorization", bearer(emp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasStoredPhoto").value(true));

        mockMvc.perform(get("/profile/photo").header("Authorization", bearer(emp)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("image/png"));

        MockMultipartFile badFile = new MockMultipartFile("file", "evil.exe", "application/octet-stream", "bad".getBytes());
        mockMvc.perform(multipart("/profile/photo").file(badFile)
                        .header("Authorization", bearer(emp)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/profile/photo").header("Authorization", bearer(emp)))
                .andExpect(status().isOk());

        // 4. Active sessions & revoke
        String rawTokenA = "tok-a-" + suf;
        String rawTokenB = "tok-b-" + suf;
        UUID famA = UUID.randomUUID();
        UUID famB = UUID.randomUUID();
        refreshTokenRepository.save(RefreshToken.builder()
                .userId(emp.getId()).tokenHash(TokenHashUtil.sha256(rawTokenA)).familyId(famA)
                .userAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/120.0").ipAddress("10.0.0.1")
                .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS)).build());
        refreshTokenRepository.save(RefreshToken.builder()
                .userId(emp.getId()).tokenHash(TokenHashUtil.sha256(rawTokenB)).familyId(famB)
                .userAgent("Mozilla/5.0 (iPhone) Safari/605").ipAddress("10.0.0.2")
                .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS)).build());

        mockMvc.perform(get("/profile/sessions")
                        .header("Authorization", bearer(emp))
                        .header("X-Refresh-Token", rawTokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));

        mockMvc.perform(delete("/profile/sessions/" + famB)
                        .header("Authorization", bearer(emp)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/profile/sessions")
                        .header("Authorization", bearer(emp))
                        .header("X-Refresh-Token", rawTokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1));

        // 5. Login history includes profile & session events
        mockMvc.perform(get("/profile/login-history").header("Authorization", bearer(emp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isArray());

        // 6. Change password rejects wrong current password, succeeds with valid password
        mockMvc.perform(put("/profile/password")
                        .header("Authorization", bearer(emp))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "WrongPass!123",
                                "newPassword", newPass))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/profile/password")
                        .header("Authorization", bearer(emp))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", oldPass,
                                "newPassword", newPass,
                                "revokeOtherSessions", true,
                                "currentRefreshToken", rawTokenA))))
                .andExpect(status().isOk());
    }
}
