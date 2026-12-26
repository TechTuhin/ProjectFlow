package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.AuthProvider;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.MaintenanceModeService;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MaintenanceModeIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private MaintenanceModeService maintenanceModeService;

    private String bearer(User u) {
        return "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(u));
    }

    @AfterEach
    void resetCache() {
        maintenanceModeService.invalidateCache();
    }

    @Test
    void maintenanceModeBlocksNonAdminsAllowsSuperAdminAndRestoresCleanly() throws Exception {
        String suf = UUID.randomUUID().toString().substring(0, 8);
        String pass = "StrongPass!2026";

        User sa = userRepository.save(User.builder()
                .email("sa-maint-" + suf + "@test.com").fullName("Super Admin")
                .passwordHash(passwordEncoder.encode(pass)).role(Role.SUPER_ADMIN)
                .authProvider(AuthProvider.LOCAL).active(true).emailVerified(true).build());
        User emp = userRepository.save(User.builder()
                .email("emp-maint-" + suf + "@test.com").fullName("Employee User")
                .passwordHash(passwordEncoder.encode(pass)).role(Role.EMPLOYEE)
                .authProvider(AuthProvider.LOCAL).active(true).emailVerified(true).build());

        try {
            // Enable maintenance mode as SUPER_ADMIN
            mockMvc.perform(patch("/admin/super/settings")
                            .header("Authorization", bearer(sa))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "maintenanceMode", true,
                                    "allowPublicRegistration", true,
                                    "requireEmailVerification", true,
                                    "platformSupportEmail", "help@projectflow.test"))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.maintenanceMode").value(true));

            // Public status endpoint reports maintenanceMode=true
            mockMvc.perform(get("/system/status"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.maintenanceMode").value(true))
                    .andExpect(jsonPath("$.data.platformSupportEmail").value("help@projectflow.test"));

            // Non-Super-Admin user CANNOT log in during maintenance mode (503, no token issued)
            mockMvc.perform(post("/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "email", emp.getEmail(),
                                    "password", pass))))
                    .andExpect(status().isServiceUnavailable());

            // Super Admin CAN still log in during maintenance mode (200)
            mockMvc.perform(post("/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "email", sa.getEmail(),
                                    "password", pass))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.accessToken").isNotEmpty());

            // Non-Super-Admin user with an existing token is also blocked with 503 Service Unavailable
            mockMvc.perform(get("/organizations").header("Authorization", bearer(emp)))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.data.maintenanceMode").value(true));

            // Super Admin still has full access
            mockMvc.perform(get("/admin/super/settings").header("Authorization", bearer(sa)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.maintenanceMode").value(true));
        } finally {
            // Always restore maintenance mode OFF
            mockMvc.perform(patch("/admin/super/settings")
                            .header("Authorization", bearer(sa))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "maintenanceMode", false,
                                    "allowPublicRegistration", true,
                                    "requireEmailVerification", true,
                                    "platformSupportEmail", "help@projectflow.test"))))
                    .andExpect(status().isOk());
        }

        // Normal user access restored immediately
        mockMvc.perform(get("/system/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maintenanceMode").value(false));
        mockMvc.perform(get("/organizations").header("Authorization", bearer(emp)))
                .andExpect(status().isOk());
    }
}
