package com.projectflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.*;
import com.projectflow.organization.Organization;
import com.projectflow.organization.OrganizationMember;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.organization.OrganizationRepository;
import com.projectflow.projectmanager.ProjectManagerDtos.*;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ProjectManagerDashboardIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationMemberRepository orgMemberRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private Organization orgA;
    private Organization orgB;
    private User pmA;
    private User pmB;
    private User empA;
    private String pmAToken;
    private String pmBToken;
    private String empAToken;

    @BeforeEach
    void setup() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        orgA = organizationRepository.save(Organization.builder().name("Org Alpha " + s).slug("pm-a-" + s).build());
        orgB = organizationRepository.save(Organization.builder().name("Org Beta " + s).slug("pm-b-" + s).build());

        pmA = saveUser("pma-" + s + "@test.com", "PM Alpha", Role.PROJECT_MANAGER);
        pmB = saveUser("pmb-" + s + "@test.com", "PM Beta", Role.PROJECT_MANAGER);
        empA = saveUser("empa-" + s + "@test.com", "Emp Alpha", Role.EMPLOYEE);

        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgA.getId()).userId(pmA.getId()).role(OrgRole.PROJECT_MANAGER).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgA.getId()).userId(empA.getId()).role(OrgRole.EMPLOYEE).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgB.getId()).userId(pmB.getId()).role(OrgRole.PROJECT_MANAGER).build());

        pmAToken = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(pmA));
        pmBToken = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(pmB));
        empAToken = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(empA));
    }

    private User saveUser(String email, String name, Role role) {
        return userRepository.save(User.builder()
                .email(email).fullName(name).role(role)
                .passwordHash(passwordEncoder.encode("StrongPassword123!"))
                .emailVerified(true).active(true).build());
    }

    @Test
    void fullPmWorkflowRequestsMilestonesTasksReviewDeliverablesAndIsolation() throws Exception {
        // Plain employee cannot access PM dashboard
        mockMvc.perform(get("/project-manager/dashboard").param("organizationId", orgA.getId().toString())
                        .header("Authorization", empAToken))
                .andExpect(status().isForbidden());

        // Cross-org PM cannot read Org A dashboard
        mockMvc.perform(get("/project-manager/dashboard").param("organizationId", orgA.getId().toString())
                        .header("Authorization", pmBToken))
                .andExpect(status().isForbidden());

        // Org A PM sends ORG_TO_ORG proposal to Org B
        CreateProjectRequestDto propReq = new CreateProjectRequestDto(
                ProjectRequestType.ORG_TO_ORG, orgB.getId(), null,
                "Joint Cloud Migration", "Move services cleanly", "Zero downtime",
                Priority.HIGH, new BigDecimal("25000.00"), LocalDate.now().plusDays(30));

        MvcResult sendRes = mockMvc.perform(post("/project-manager/requests")
                        .param("organizationId", orgA.getId().toString())
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(propReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn();
        String requestId = objectMapper.readTree(sendRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // Org A PM cannot accept their own sent request
        mockMvc.perform(post("/project-manager/requests/" + requestId + "/accept")
                        .header("Authorization", pmAToken))
                .andExpect(status().isForbidden());

        // Org B PM accepts -> project workspace created automatically!
        MvcResult acceptRes = mockMvc.perform(post("/project-manager/requests/" + requestId + "/accept")
                        .header("Authorization", pmBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RequestActionDto("Accepted for Q1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.data.createdProjectId").isNotEmpty())
                .andReturn();
        String acceptedProjectId = objectMapper.readTree(acceptRes.getResponse().getContentAsString()).path("data").path("createdProjectId").asText();

        // Create mandatory milestone on accepted project
        MvcResult msRes = mockMvc.perform(post("/project-manager/projects/" + acceptedProjectId + "/milestones")
                        .header("Authorization", pmBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateMilestoneRequest(
                                "Security Sign-off", "Final audit", LocalDate.now().plusDays(15), pmB.getId(), true))))
                .andExpect(status().isCreated())
                .andReturn();
        String milestoneId = objectMapper.readTree(msRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // Cannot mark project COMPLETED while mandatory milestone is pending!
        UpdatePmProjectRequest completeAttempt = new UpdatePmProjectRequest(
                "Joint Cloud Migration", "Move services", "Zero downtime",
                ProjectStatus.COMPLETED, Priority.HIGH, new BigDecimal("25000.00"), null, LocalDate.now().plusDays(30));
        mockMvc.perform(put("/project-manager/projects/" + acceptedProjectId)
                        .header("Authorization", pmBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(completeAttempt)))
                .andExpect(status().isBadRequest());

        // Complete milestone -> now project can be marked COMPLETED!
        mockMvc.perform(patch("/project-manager/milestones/" + milestoneId)
                        .header("Authorization", pmBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateMilestoneRequest(null, null, null, null, true, MilestoneStatus.COMPLETED))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        mockMvc.perform(put("/project-manager/projects/" + acceptedProjectId)
                        .header("Authorization", pmBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(completeAttempt)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        // Org A PM creates project, assigns task to empA, reviews submission
        MvcResult projRes = mockMvc.perform(post("/project-manager/projects")
                        .param("organizationId", orgA.getId().toString())
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreatePmProjectRequest(
                                "Internal Platform", "INT-1", "Core", "Ship MVP", Priority.HIGH,
                                new BigDecimal("10000"), LocalDate.now(), LocalDate.now().plusDays(20), null, null))))
                .andExpect(status().isCreated())
                .andReturn();
        String projAId = objectMapper.readTree(projRes.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult taskRes = mockMvc.perform(post("/project-manager/tasks")
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreatePmTaskRequest(
                                UUID.fromString(projAId), "Build API Gateway", "Routes", empA.getId(), Priority.HIGH,
                                LocalDate.now(), LocalDate.now().plusDays(5), 8.0))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ASSIGNED"))
                .andReturn();
        String taskId = objectMapper.readTree(taskRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // PM approves task -> COMPLETED
        mockMvc.perform(post("/project-manager/tasks/" + taskId + "/review")
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReviewDecisionRequest(ReviewStatus.APPROVED, "Looks great"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        // Deliverable create -> submit -> approve with review history
        MvcResult delivRes = mockMvc.perform(post("/project-manager/projects/" + projAId + "/deliverables")
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateDeliverableRequest("Phase 1 Package", "Docs + build", null))))
                .andExpect(status().isCreated())
                .andReturn();
        String delivId = objectMapper.readTree(delivRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(post("/project-manager/deliverables/" + delivId + "/submit")
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new SubmitDeliverableRequest("Final v1.0"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reviewStatus").value("IN_REVIEW"));

        MvcResult revRes = mockMvc.perform(post("/project-manager/deliverables/" + delivId + "/review")
                        .header("Authorization", pmAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReviewDecisionRequest(ReviewStatus.APPROVED, "Approved"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reviewStatus").value("APPROVED"))
                .andReturn();
        JsonNode revJson = objectMapper.readTree(revRes.getResponse().getContentAsString());
        org.assertj.core.api.Assertions.assertThat(revJson.path("data").path("reviews").size()).isEqualTo(2);

        // Reports endpoint returns factual data
        mockMvc.perform(get("/project-manager/reports").param("organizationId", orgA.getId().toString())
                        .header("Authorization", pmAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalProjects").value(1))
                .andExpect(jsonPath("$.data.taskCompletionRate").value(100));
    }
}
