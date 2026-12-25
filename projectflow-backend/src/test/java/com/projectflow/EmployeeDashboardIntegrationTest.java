package com.projectflow;

import com.projectflow.common.Enums.*;
import com.projectflow.employee.EmployeeDtos.SubmitTaskRequest;
import com.projectflow.employee.EmployeeDtos.UpdateEmployeeProfileRequest;
import com.projectflow.employee.EmployeeDtos.UpdateTaskStatusRequest;
import com.projectflow.organization.Organization;
import com.projectflow.organization.OrganizationMember;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.organization.OrganizationRepository;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.task.Task;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class EmployeeDashboardIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationMemberRepository orgMemberRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ProjectMemberRepository projectMemberRepository;
    @Autowired private TaskRepository taskRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private User emp1;
    private User emp2;
    private User pm;
    private Organization orgA;
    private Organization orgB;
    private Project assignedProject;
    private Project unrelatedProject;
    private Project otherOrgProject;
    private Task emp1Task;
    private String emp1Token;
    private String emp2Token;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        pm = saveUser("pm-" + suffix + "@test.com", "Alex PM", Role.PROJECT_MANAGER);
        emp1 = saveUser("emp1-" + suffix + "@test.com", "Jordan Employee", Role.EMPLOYEE);
        emp2 = saveUser("emp2-" + suffix + "@test.com", "Casey Peer", Role.EMPLOYEE);

        orgA = organizationRepository.save(Organization.builder().name("Alpha Corp").slug("alpha-" + suffix).build());
        orgB = organizationRepository.save(Organization.builder().name("Beta Corp").slug("beta-" + suffix).build());

        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgA.getId()).userId(pm.getId()).role(OrgRole.PROJECT_MANAGER).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgA.getId()).userId(emp1.getId()).role(OrgRole.EMPLOYEE).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgA.getId()).userId(emp2.getId()).role(OrgRole.EMPLOYEE).build());
        orgMemberRepository.save(OrganizationMember.builder().organizationId(orgB.getId()).userId(pm.getId()).role(OrgRole.PROJECT_MANAGER).build());

        assignedProject = projectRepository.save(Project.builder()
                .organizationId(orgA.getId()).name("Employee Portal").code("EMP" + suffix.toUpperCase())
                .status(ProjectStatus.IN_PROGRESS).priority(Priority.HIGH).deadline(LocalDate.now().plusDays(10)).build());
        unrelatedProject = projectRepository.save(Project.builder()
                .organizationId(orgA.getId()).name("Secret Exec Project").code("SEC" + suffix.toUpperCase())
                .status(ProjectStatus.IN_PROGRESS).priority(Priority.CRITICAL).build());
        otherOrgProject = projectRepository.save(Project.builder()
                .organizationId(orgB.getId()).name("Beta Confidential").code("BET" + suffix.toUpperCase())
                .status(ProjectStatus.PLANNING).priority(Priority.LOW).build());

        projectMemberRepository.save(ProjectMember.builder().projectId(assignedProject.getId()).userId(pm.getId()).role(ProjectRole.PROJECT_MANAGER).build());
        projectMemberRepository.save(ProjectMember.builder().projectId(assignedProject.getId()).userId(emp1.getId()).role(ProjectRole.EMPLOYEE).build());

        emp1Task = taskRepository.save(Task.builder()
                .organizationId(orgA.getId()).projectId(assignedProject.getId())
                .title("Implement Login UI").status(TaskStatus.ASSIGNED).priority(Priority.HIGH)
                .assigneeId(emp1.getId()).reporterId(pm.getId())
                .startDate(LocalDate.now()).dueDate(LocalDate.now().plusDays(3)).build());

        emp1Token = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(emp1));
        emp2Token = "Bearer " + jwtTokenProvider.generateAccessToken(new CustomUserDetails(emp2));
    }

    private User saveUser(String email, String name, Role role) {
        return userRepository.save(User.builder()
                .email(email).fullName(name).role(role)
                .passwordHash(passwordEncoder.encode("StrongPassword123!"))
                .emailVerified(true).active(true).build());
    }

    @Test
    void employeeDashboardAndAssignedProjectsRespectIsolation() throws Exception {
        mockMvc.perform(get("/employee/dashboard").header("Authorization", emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalAssignedProjects").value(1))
                .andExpect(jsonPath("$.data.totalAssignedTasks").value(1))
                .andExpect(jsonPath("$.data.pendingTasks").value(1));

        mockMvc.perform(get("/employee/projects").header("Authorization", emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].id").value(assignedProject.getId().toString()));

        // Unrelated project inside same org must be rejected
        mockMvc.perform(get("/employee/projects/" + unrelatedProject.getId()).header("Authorization", emp1Token))
                .andExpect(status().isForbidden());

        // Cross-org project must be rejected
        mockMvc.perform(get("/employee/projects/" + otherOrgProject.getId()).header("Authorization", emp1Token))
                .andExpect(status().isForbidden());
    }

    @Test
    void employeeCanStartBlockAndSubmitTaskButCannotSelfCompleteOrModifyOthersTask() throws Exception {
        // Start task
        mockMvc.perform(patch("/employee/tasks/" + emp1Task.getId() + "/status")
                        .header("Authorization", emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateTaskStatusRequest(TaskStatus.IN_PROGRESS, 40, null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.data.progressPercent").value(40));

        // BLOCKED without reason rejected
        mockMvc.perform(patch("/employee/tasks/" + emp1Task.getId() + "/status")
                        .header("Authorization", emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateTaskStatusRequest(TaskStatus.BLOCKED, null, ""))))
                .andExpect(status().isBadRequest());

        // Employee cannot bypass manager review by setting COMPLETED directly
        mockMvc.perform(patch("/employee/tasks/" + emp1Task.getId() + "/status")
                        .header("Authorization", emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateTaskStatusRequest(TaskStatus.COMPLETED, 100, null))))
                .andExpect(status().isForbidden());

        // Another employee cannot modify emp1's task
        mockMvc.perform(patch("/employee/tasks/" + emp1Task.getId() + "/status")
                        .header("Authorization", emp2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateTaskStatusRequest(TaskStatus.IN_PROGRESS, 50, null))))
                .andExpect(status().isForbidden());

        // Submit deliverable succeeds
        mockMvc.perform(post("/employee/tasks/" + emp1Task.getId() + "/submit")
                        .header("Authorization", emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new SubmitTaskRequest("Ready for QA review"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.progressPercent").value(100));
    }

    @Test
    void fileUploadEnforcesAllowlistAndProfileCannotEscalateRole() throws Exception {
        MockMultipartFile validFile = new MockMultipartFile("file", "notes.txt", "text/plain", "Deliverable notes".getBytes());
        mockMvc.perform(multipart("/employee/files/upload")
                        .file(validFile)
                        .param("taskId", emp1Task.getId().toString())
                        .header("Authorization", emp1Token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.fileName").value("notes.txt"));

        MockMultipartFile blockedFile = new MockMultipartFile("file", "script.exe", "application/octet-stream", "MZ".getBytes());
        mockMvc.perform(multipart("/employee/files/upload")
                        .file(blockedFile)
                        .param("taskId", emp1Task.getId().toString())
                        .header("Authorization", emp1Token))
                .andExpect(status().isBadRequest());

        UpdateEmployeeProfileRequest profileReq = new UpdateEmployeeProfileRequest(
                "Jordan Updated", "Senior Developer", "555-0101", "India", "Engineering", "dark");
        mockMvc.perform(patch("/employee/profile")
                        .header("Authorization", emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(profileReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName").value("Jordan Updated"))
                .andExpect(jsonPath("$.data.role").value("EMPLOYEE"));

        assertThat(userRepository.findById(emp1.getId()).orElseThrow().getRole()).isEqualTo(Role.EMPLOYEE);
    }
}
