package com.projectflow.project;

import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.common.Enums.*;
import com.projectflow.common.PageResponse;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.EmailService;
import com.projectflow.notification.NotificationService;
import com.projectflow.organization.*;
import com.projectflow.project.ProjectDtos.*;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TeamRepository teamRepository;
    private final UserRepository userRepository;
    private final OrganizationAccessService orgAccessService;
    private final OrganizationRepository organizationRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AuditService auditService;
    private final AppProperties appProperties;

    @Transactional(readOnly = true)
    public PageResponse<ProjectResponse> listProjects(UUID orgId, ProjectStatus status, String search,
                                                      boolean includeArchived, Pageable pageable) {
        if (SecurityUtils.currentUser().getRole() == Role.CLIENT) {
            UUID userId = SecurityUtils.currentUserId();
            if (!clientAccessRepository.existsByOrganizationIdAndClientUserIdAndStatus(
                    orgId, userId, ClientAccessStatus.APPROVED)) {
                throw ApiException.forbidden("Client access to this organization is not approved");
            }
            Set<UUID> allowedProjectIds = projectMemberRepository.findByUserId(userId).stream()
                    .map(ProjectMember::getProjectId)
                    .collect(Collectors.toSet());
            List<ProjectResponse> shared = projectRepository.findAllById(allowedProjectIds).stream()
                    .filter(p -> p.getOrganizationId().equals(orgId) && p.isArchived() == includeArchived)
                    .filter(p -> status == null || p.getStatus() == status)
                    .filter(p -> !StringUtils.hasText(search) || p.getName().toLowerCase().contains(search.trim().toLowerCase()))
                    .map(p -> toResponse(p, false))
                    .toList();
            return PageResponse.<ProjectResponse>builder()
                    .content(shared)
                    .page(0)
                    .size(shared.size())
                    .totalElements(shared.size())
                    .totalPages(shared.isEmpty() ? 0 : 1)
                    .first(true)
                    .last(true)
                    .build();
        }
        orgAccessService.requireMembership(orgId);
        Page<Project> page;
        if (StringUtils.hasText(search)) {
            page = projectRepository.findByOrganizationIdAndArchivedAndNameContainingIgnoreCase(
                    orgId, includeArchived, search.trim(), pageable);
        } else if (status != null) {
            page = projectRepository.findByOrganizationIdAndStatusAndArchived(orgId, status, includeArchived, pageable);
        } else {
            page = projectRepository.findByOrganizationIdAndArchived(orgId, includeArchived, pageable);
        }
        return PageResponse.from(page.map(p -> toResponse(p, false)));
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProject(UUID projectId) {
        Project project = findAndVerifyAccess(projectId);
        return toResponse(project, true);
    }

    @Transactional
    public ProjectResponse createProject(UUID orgId, CreateProjectRequest request) {
        orgAccessService.requireManagerOrAdmin(orgId);
        String code = request.getCode().trim().toUpperCase();
        if (projectRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw ApiException.conflict("A project with code '" + code + "' already exists in this organization");
        }
        if (request.getTeamId() != null) {
            Team team = teamRepository.findById(request.getTeamId())
                    .filter(t -> t.getOrganizationId().equals(orgId))
                    .orElseThrow(() -> ApiException.badRequest("Team does not belong to this organization"));
            request.setTeamId(team.getId());
        }

        UUID userId = SecurityUtils.currentUserId();
        Project project = Project.builder()
                .organizationId(orgId)
                .teamId(request.getTeamId())
                .name(request.getName().trim())
                .code(code)
                .description(request.getDescription())
                .status(request.getStatus() != null ? request.getStatus() : ProjectStatus.PLANNING)
                .priority(request.getPriority() != null ? request.getPriority() : Priority.MEDIUM)
                .startDate(request.getStartDate())
                .deadline(request.getDeadline())
                .progressPercent(0)
                .archived(false)
                .createdBy(userId)
                .build();
        project = projectRepository.save(project);

        projectMemberRepository.save(ProjectMember.builder()
                .projectId(project.getId())
                .userId(userId)
                .role(ProjectRole.PROJECT_MANAGER)
                .build());

        auditService.log(orgId, userId, SecurityUtils.currentUser().getEmail(),
                "PROJECT_CREATED", "PROJECT", project.getId(),
                "Created project " + project.getName() + " (" + project.getCode() + ")", null);

        return toResponse(project, true);
    }

    @Transactional
    public ProjectResponse updateProject(UUID projectId, UpdateProjectRequest request) {
        Project project = findAndVerifyManagerAccess(projectId);
        final UUID orgId = project.getOrganizationId();
        if (request.getTeamId() != null) {
            teamRepository.findById(request.getTeamId())
                    .filter(t -> t.getOrganizationId().equals(orgId))
                    .orElseThrow(() -> ApiException.badRequest("Team does not belong to this organization"));
        }
        project.setName(request.getName().trim());
        project.setDescription(request.getDescription());
        project.setTeamId(request.getTeamId());
        if (request.getStatus() != null) project.setStatus(request.getStatus());
        if (request.getPriority() != null) project.setPriority(request.getPriority());
        project.setStartDate(request.getStartDate());
        project.setDeadline(request.getDeadline());
        if (request.getProgressPercent() != null) {
            project.setProgressPercent(request.getProgressPercent());
        }
        project = projectRepository.save(project);

        auditService.log(project.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PROJECT_UPDATED", "PROJECT", project.getId(),
                "Updated project " + project.getName() + " (status=" + project.getStatus() + ")", null);

        return toResponse(project, true);
    }

    @Transactional
    public ProjectResponse archiveProject(UUID projectId, boolean archived) {
        Project project = findAndVerifyManagerAccess(projectId);
        project.setArchived(archived);
        if (archived) {
            project.setStatus(ProjectStatus.ARCHIVED);
        } else if (project.getStatus() == ProjectStatus.ARCHIVED) {
            project.setStatus(ProjectStatus.IN_PROGRESS);
        }
        project = projectRepository.save(project);

        auditService.log(project.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                archived ? "PROJECT_ARCHIVED" : "PROJECT_RESTORED", "PROJECT", project.getId(),
                (archived ? "Archived" : "Restored") + " project " + project.getName(), null);

        return toResponse(project, true);
    }

    @Transactional
    public ProjectResponse addMember(UUID projectId, AddProjectMemberRequest request) {
        Project project = findAndVerifyManagerAccess(projectId);
        boolean isApprovedClient = clientAccessRepository.existsByOrganizationIdAndClientUserIdAndStatus(
                project.getOrganizationId(), request.getUserId(), ClientAccessStatus.APPROVED);
        if (!orgAccessService.isMember(project.getOrganizationId(), request.getUserId()) && !isApprovedClient) {
            throw ApiException.badRequest("User must belong to the organization (or be an approved client) before joining this project");
        }
        User user = userRepository.findById(request.getUserId())
                .orElseThrow(() -> ApiException.notFound("User not found"));

        Optional<ProjectMember> existing = projectMemberRepository.findByProjectIdAndUserId(projectId, user.getId());
        if (existing.isPresent()) {
            existing.get().setRole(request.getRole());
            projectMemberRepository.save(existing.get());
        } else {
            projectMemberRepository.save(ProjectMember.builder()
                    .projectId(projectId)
                    .userId(user.getId())
                    .role(request.getRole())
                    .build());

            String orgName = organizationRepository.findById(project.getOrganizationId())
                    .map(Organization::getName).orElse("ProjectFlow");
            String link = appProperties.getFrontendUrl() + "/projects/" + projectId;
            notificationService.notify(project.getOrganizationId(), user.getId(), SecurityUtils.currentUserId(),
                    NotificationType.PROJECT_INVITATION,
                    "Invited to project: " + project.getName(),
                    "You were added to " + project.getName() + " as " + request.getRole(),
                    "PROJECT", projectId);
            emailService.sendProjectInvitationEmail(user.getEmail(), user.getFullName(), orgName, project.getName(), link);
        }

        auditService.log(project.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PROJECT_MEMBER_ADDED", "PROJECT", projectId,
                "Added " + user.getEmail() + " (" + request.getRole() + ")", null);

        return toResponse(project, true);
    }

    @Transactional
    public ProjectResponse removeMember(UUID projectId, UUID userId) {
        Project project = findAndVerifyManagerAccess(projectId);
        projectMemberRepository.deleteByProjectIdAndUserId(projectId, userId);
        auditService.log(project.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "PROJECT_MEMBER_REMOVED", "PROJECT", projectId, "Removed user " + userId, null);
        return toResponse(project, true);
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> getProjectHistory(UUID projectId) {
        findAndVerifyAccess(projectId);
        return auditService.findEntityHistory("PROJECT", projectId);
    }

    @Transactional(readOnly = true)
    public Project findAndVerifyAccess(UUID projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        if (SecurityUtils.currentUser().getRole() == Role.CLIENT) {
            UUID userId = SecurityUtils.currentUserId();
            boolean approvedClient = clientAccessRepository.existsByOrganizationIdAndClientUserIdAndStatus(
                    project.getOrganizationId(), userId, ClientAccessStatus.APPROVED);
            boolean explicitlyShared = projectMemberRepository.existsByProjectIdAndUserId(projectId, userId);
            if (!approvedClient || !explicitlyShared) {
                throw ApiException.forbidden("You do not have access to this project");
            }
            return project;
        }
        orgAccessService.requireMembership(project.getOrganizationId());
        return project;
    }

    @Transactional(readOnly = true)
    public Project findAndVerifyManagerAccess(UUID projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        OrgRole orgRole = orgAccessService.requireMembership(project.getOrganizationId());
        if (orgRole == OrgRole.ORGANIZATION_ADMIN || orgRole == OrgRole.PROJECT_MANAGER) {
            return project;
        }
        boolean isProjMgr = projectMemberRepository.findByProjectIdAndUserId(projectId, SecurityUtils.currentUserId())
                .map(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER)
                .orElse(false);
        if (!isProjMgr) {
            throw ApiException.forbidden("Project manager or organization admin permissions required");
        }
        return project;
    }

    @Transactional
    public void updateProgress(UUID projectId, int progressPercent) {
        projectRepository.findById(projectId).ifPresent(p -> {
            p.setProgressPercent(Math.max(0, Math.min(100, progressPercent)));
            if (progressPercent == 100 && !p.isArchived()) {
                p.setStatus(ProjectStatus.COMPLETED);
            }
            projectRepository.save(p);
        });
    }

    private ProjectResponse toResponse(Project p, boolean includeMembers) {
        String teamName = p.getTeamId() != null
                ? teamRepository.findById(p.getTeamId()).map(Team::getName).orElse(null)
                : null;
        List<ProjectMemberResponse> members = null;
        long memberCount = projectMemberRepository.countByProjectId(p.getId());
        if (includeMembers) {
            List<ProjectMember> pms = projectMemberRepository.findByProjectId(p.getId());
            Map<UUID, User> users = userRepository.findAllById(pms.stream().map(ProjectMember::getUserId).toList())
                    .stream().collect(Collectors.toMap(User::getId, Function.identity()));
            members = pms.stream().map(pm -> {
                User u = users.get(pm.getUserId());
                return ProjectMemberResponse.builder()
                        .userId(pm.getUserId())
                        .fullName(u != null ? u.getFullName() : "Unknown")
                        .email(u != null ? u.getEmail() : "")
                        .role(pm.getRole())
                        .joinedAt(pm.getJoinedAt())
                        .build();
            }).toList();
        }
        return ProjectResponse.builder()
                .id(p.getId())
                .organizationId(p.getOrganizationId())
                .teamId(p.getTeamId())
                .teamName(teamName)
                .name(p.getName())
                .code(p.getCode())
                .description(p.getDescription())
                .status(p.getStatus())
                .priority(p.getPriority())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .progressPercent(p.getProgressPercent())
                .archived(p.isArchived())
                .memberCount(memberCount)
                .members(members)
                .createdAt(p.getCreatedAt())
                .updatedAt(p.getUpdatedAt())
                .build();
    }
}
