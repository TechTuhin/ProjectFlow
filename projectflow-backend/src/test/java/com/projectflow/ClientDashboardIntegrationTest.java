package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.client.ClientDtos.*;
import com.projectflow.common.Enums.*;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectRepository;
import com.projectflow.projectmanager.ProjectDeliverable;
import com.projectflow.projectmanager.ProjectDeliverableRepository;
import com.projectflow.projectmanager.ProjectRequest;
import com.projectflow.projectmanager.ProjectRequestRepository;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ClientDashboardIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationMemberRepository orgMemberRepository;
    @Autowired private ClientOrganizationAccessRepository clientAccessRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ProjectRequestRepository requestRepository;
    @Autowired private ProjectDeliverableRepository deliverableRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private User client;
    private User pm;
    private Organization org;
    private Project privateProject;
    private String clientToken;

    @BeforeEach
    void setup() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        pm = saveUser("cpm-" + s + "@test.com", "Morgan PM", Role.PROJECT_MANAGER);
        client = saveUser("cli-" + s + "@test.com", "Taylor Client", Role.CLIENT);
        org = organizationRepository.save(Organization.builder()
                .name("Horizon Studio " + s).slug("horizon-" + s)
                .officialEmail("secret-billing-" + s + "@horizon.test")
                .phoneNumber("+1-555-9999").description("Design & Engineering").build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(org.getId()).userId(pm.getId()).role(OrgRole.PROJECT_MANAGER).build());
        clientAccessRepository.save(ClientOrganizationAccess.builder().organizationId(org.getId()).clientUserId(client.getId()).status(ClientAccessStatus.APPROVED).build());

        privateProject = projectRepository.save(Project.builder()
                .organizationId(org.getId()).name("Internal Secret").code("SEC-" + s.toUpperCase())
                .status(ProjectStatus.IN_PROGRESS).priority(Priority.HIGH).build());

        clientToken = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(client));
    }

    private User saveUser(String email, String name, Role role) {
        return userRepository.save(User.builder()
                .email(email).fullName(name).role(role)
                .passwordHash(passwordEncoder.encode("StrongPassword123!"))
                .emailVerified(true).active(true).build());
    }

    @Test
    void clientDiscoveryHidesPrivateOrgDataAndWorkflowEnforcesIsolation() throws Exception {
        // Discover orgs must NOT leak officialEmail or phoneNumber
        MvcResult orgRes = mockMvc.perform(get("/client/organizations").param("search", "Horizon")
                        .header("Authorization", clientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].name").value(org.getName()))
                .andReturn();
        assertThat(orgRes.getResponse().getContentAsString())
                .doesNotContain("secret-billing")
                .doesNotContain("+1-555-9999");

        // Unrelated private project must return 403
        mockMvc.perform(get("/client/projects/" + privateProject.getId())
                        .header("Authorization", clientToken))
                .andExpect(status().isForbidden());

        // Client cannot access PM dashboard
        mockMvc.perform(get("/project-manager/dashboard").param("organizationId", org.getId().toString())
                        .header("Authorization", clientToken))
                .andExpect(status().isForbidden());

        // Client creates a CLIENT_TO_ORG request
        CreateClientProjectRequest reqDto = new CreateClientProjectRequest(
                org.getId(), "Marketing Website", "Modern site", "Web", "Figma + React", "Fast load",
                Priority.HIGH, new BigDecimal("15000"), LocalDate.now().plusDays(5), LocalDate.now().plusDays(35));
        mockMvc.perform(post("/client/requests")
                        .header("Authorization", clientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reqDto)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"));

        // Org sends ORG_TO_CLIENT proposal -> Client accepts -> Linked project created
        ProjectRequest proposal = requestRepository.save(ProjectRequest.builder()
                .requestType(ProjectRequestType.ORG_TO_CLIENT)
                .senderOrganizationId(org.getId())
                .senderUserId(pm.getId())
                .recipientClientUserId(client.getId())
                .title("Mobile Companion App")
                .description("iOS and Android")
                .proposedBudget(new BigDecimal("30000"))
                .proposedDeadline(LocalDate.now().plusDays(60))
                .status(ProjectRequestStatus.PENDING)
                .build());

        MvcResult acceptRes = mockMvc.perform(post("/client/proposals/" + proposal.getId() + "/accept")
                        .header("Authorization", clientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ClientDecisionDto("Approved, let's start!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACCEPTED"))
                .andReturn();
        String linkedProjId = objectMapper.readTree(acceptRes.getResponse().getContentAsString())
                .path("data").path("createdProjectId").asText();

        // Client can now view linked project & message team
        mockMvc.perform(get("/client/projects/" + linkedProjId).header("Authorization", clientToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Mobile Companion App"));

        mockMvc.perform(post("/client/projects/" + linkedProjId + "/messages")
                        .header("Authorization", clientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new SendClientMessageRequest("Excited to kick off!"))))
                .andExpect(status().isCreated());

        // Client approves deliverable and review history is stored
        ProjectDeliverable deliv = deliverableRepository.save(ProjectDeliverable.builder()
                .projectId(UUID.fromString(linkedProjId))
                .title("Clickable Prototype")
                .reviewStatus(ReviewStatus.IN_REVIEW)
                .build());
        mockMvc.perform(post("/client/deliverables/" + deliv.getId() + "/approve")
                        .header("Authorization", clientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ClientDecisionDto("Looks awesome!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reviewStatus").value("APPROVED"))
                .andExpect(jsonPath("$.data.reviews.length()").value(1));

        // Client profile update cannot escalate role
        mockMvc.perform(patch("/client/profile")
                        .header("Authorization", clientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateClientProfileRequest("Taylor Updated", "555-0001", "Taylor LLC", "India", "light"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("CLIENT"))
                .andExpect(jsonPath("$.data.companyName").value("Taylor LLC"));
    }
}
