package com.projectflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProjectFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void unauthenticatedAccessReturns401() throws Exception {
        mockMvc.perform(get("/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void fullEndToEndWorkflowWithRbacAndAiApproval() throws Exception {
        // 1. Register user + organization
        String registerPayload = objectMapper.writeValueAsString(Map.of(
                "fullName", "Integration Tester",
                "email", "e2e@projectflow.dev",
                "password", "StrongPass123!",
                "organizationName", "ProjectFlow E2E"
        ));

        MvcResult regResult = mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regResult.getResponse().getContentAsString());
        String accessToken = regJson.path("data").path("accessToken").asText();
        String refreshToken = regJson.path("data").path("refreshToken").asText();

        // 2. Fetch organizations
        MvcResult orgsResult = mockMvc.perform(get("/organizations")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andReturn();
        String orgId = objectMapper.readTree(orgsResult.getResponse().getContentAsString())
                .path("data").path(0).path("id").asText();
        assertThat(orgId).isNotBlank();

        // 3. RBAC check: ORGANIZATION_ADMIN must NOT access SUPER_ADMIN routes
        mockMvc.perform(get("/admin/super/dashboard")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isForbidden());

        // 4. Create Project
        String projectPayload = objectMapper.writeValueAsString(Map.of(
                "name", "Core SaaS Launch",
                "code", "CSL1",
                "description", "Launch v1 platform",
                "priority", "HIGH"
        ));
        MvcResult projResult = mockMvc.perform(post("/organizations/" + orgId + "/projects")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(projectPayload))
                .andExpect(status().isCreated())
                .andReturn();
        String projectId = objectMapper.readTree(projResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // 5. Create Task & Move across Kanban to DONE -> project progress becomes 100%
        String taskPayload = objectMapper.writeValueAsString(Map.of(
                "title", "Verify JWT Auth",
                "priority", "CRITICAL"
        ));
        MvcResult taskResult = mockMvc.perform(post("/projects/" + projectId + "/tasks")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(taskPayload))
                .andExpect(status().isCreated())
                .andReturn();
        String taskId = objectMapper.readTree(taskResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(patch("/tasks/" + taskId + "/move")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DONE", "position", 0))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"));

        mockMvc.perform(get("/projects/" + projectId)
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.progressPercent").value(100));

        // 6. AI generation requires approval -> approve & apply subtasks
        MvcResult aiResult = mockMvc.perform(post("/organizations/" + orgId + "/ai/generate")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "featureType", "BREAK_INTO_SUBTASKS",
                                "projectId", projectId,
                                "taskId", taskId
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING_APPROVAL"))
                .andReturn();
        String aiGenId = objectMapper.readTree(aiResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(post("/ai/generations/" + aiGenId + "/approve")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("applyChanges", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPLIED"));

        // 7. Chat room + message persistence
        MvcResult roomResult = mockMvc.perform(post("/projects/" + projectId + "/chat")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andReturn();
        String roomId = objectMapper.readTree(roomResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(post("/chat/rooms/" + roomId + "/messages")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("content", "Hello ProjectFlow team!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content").value("Hello ProjectFlow team!"));

        // 8. Refresh token rotation
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("refreshToken", refreshToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty());
    }
}
