package com.projectflow.client;

import com.projectflow.audit.AuditLogRepository;
import com.projectflow.audit.AuditService;
import com.projectflow.audit.AuditService.AuditLogResponse;
import com.projectflow.chat.ChatMessage;
import com.projectflow.chat.ChatMessageRepository;
import com.projectflow.chat.ChatRoom;
import com.projectflow.chat.ChatRoomRepository;
import com.projectflow.client.ClientDtos.*;
import com.projectflow.common.Enums.*;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.notification.NotificationService;
import com.projectflow.notification.NotificationService.NotificationResponse;
import com.projectflow.organization.*;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.projectmanager.*;
import com.projectflow.security.SecurityUtils;
import com.projectflow.storage.FileStorageService;
import com.projectflow.task.Task;
import com.projectflow.task.TaskAttachment;
import com.projectflow.task.TaskAttachmentRepository;
import com.projectflow.task.TaskRepository;
import com.projectflow.task.TaskService.DownloadedAttachment;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClientDashboardService {

    private static final Set<ProjectStatus> REVIEW_PROJECT_STATUSES = Set.of(
            ProjectStatus.UNDER_REVIEW, ProjectStatus.SUBMITTED, ProjectStatus.CLIENT_REVIEW);
    private static final Set<ProjectRequestStatus> PENDING_REQ_STATUSES = Set.of(
            ProjectRequestStatus.PENDING, ProjectRequestStatus.UNDER_REVIEW, ProjectRequestStatus.CHANGES_REQUESTED);

    private final OrganizationRepository organizationRepository;
    private final OrganizationMemberRepository orgMemberRepository;
    private final ClientOrganizationAccessRepository clientAccessRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectRequestRepository requestRepository;
    private final MilestoneRepository milestoneRepository;
    private final ProjectDeliverableRepository deliverableRepository;
    private final ProjectReviewRepository reviewRepository;
    private final ProjectMeetingRepository meetingRepository;
    private final TaskRepository taskRepository;
    private final TaskAttachmentRepository attachmentRepository;
    private final FileStorageService fileStorageService;
    private final ChatRoomRepository chatRoomRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final AuditLogRepository auditLogRepository;

    @Transactional(readOnly = true)
    public ClientDashboardResponse getDashboard() {
        UUID userId = SecurityUtils.currentUserId();
        List<Project> myProjects = loadClientProjects(userId);
        List<UUID> projectIds = myProjects.stream().map(Project::getId).toList();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        long active = myProjects.stream()
                .filter(p -> p.getStatus() == ProjectStatus.IN_PROGRESS || p.getStatus() == ProjectStatus.PLANNING || p.getStatus() == ProjectStatus.ACCEPTED)
                .count();
        long underReview = myProjects.stream().filter(p -> REVIEW_PROJECT_STATUSES.contains(p.getStatus())).count();
        long completed = myProjects.stream().filter(p -> p.getStatus() == ProjectStatus.COMPLETED).count();

        List<ProjectRequest> mySent = requestRepository.findBySenderUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(r -> r.getRequestType() == ProjectRequestType.CLIENT_TO_ORG).toList();
        List<ProjectRequest> myProposals = requestRepository.findByRecipientClientUserIdOrderByCreatedAtDesc(userId);

        long pendingRequests = mySent.stream().filter(r -> PENDING_REQ_STATUSES.contains(r.getStatus())).count();
        long pendingProposalsCount = myProposals.stream().filter(r -> PENDING_REQ_STATUSES.contains(r.getStatus())).count();

        List<ClientDeliverableItem> recentDeliverables = projectIds.isEmpty() ? List.of() :
                deliverableRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds).stream()
                        .limit(6)
                        .map(this::toDeliverableItem)
                        .toList();

        List<ClientMeetingItem> meetings = loadMeetingsForClient(userId, projectIds).stream()
                .filter(m -> !"CANCELLED".equalsIgnoreCase(m.getStatus()))
                .limit(5)
                .toList();

        PageResponse<NotificationResponse> notifPage =
                notificationService.listMyNotifications(false, PageRequest.of(0, 8));
        List<AuditLogResponse> activities = auditLogRepository.findTop30ByUserIdOrderByCreatedAtDesc(userId).stream()
                .limit(10)
                .map(AuditLogResponse::from)
                .toList();

        return ClientDashboardResponse.builder()
                .totalProjects(myProjects.size())
                .activeProjects(active)
                .pendingRequests(pendingRequests)
                .receivedProposals(pendingProposalsCount)
                .projectsUnderReview(underReview)
                .completedProjects(completed)
                .unreadNotificationsCount(notificationService.unreadCount())
                .recentProjects(myProjects.stream().limit(5).map(p -> toProjectSummary(p, today)).toList())
                .pendingProposalItems(myProposals.stream().filter(r -> PENDING_REQ_STATUSES.contains(r.getStatus())).limit(5).map(this::toRequestResponse).toList())
                .recentDeliverables(recentDeliverables)
                .upcomingMeetings(meetings)
                .notifications(notifPage.getContent())
                .recentActivities(activities)
                .build();
    }

    // --- Public Organization Discovery (NO private org/employee data exposed) ---

    @Transactional(readOnly = true)
    public List<PublicOrganizationItem> discoverOrganizations(String search) {
        UUID userId = SecurityUtils.currentUserId();
        Map<UUID, String> accessMap = new HashMap<>();
        for (ClientOrganizationAccess a : clientAccessRepository.findByClientUserIdOrderByCreatedAtDesc(userId)) {
            accessMap.put(a.getOrganizationId(), a.getStatus().name());
        }
        String q = StringUtils.hasText(search) ? search.trim().toLowerCase() : null;
        return organizationRepository.findAll().stream()
                .filter(Organization::isActive)
                .filter(o -> q == null || o.getName().toLowerCase().contains(q)
                        || (o.getDescription() != null && o.getDescription().toLowerCase().contains(q))
                        || (o.getOrganizationType() != null && o.getOrganizationType().toLowerCase().contains(q)))
                .map(o -> toPublicOrg(o, accessMap.get(o.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public PublicOrganizationItem getOrganizationProfile(UUID orgId) {
        UUID userId = SecurityUtils.currentUserId();
        Organization o = organizationRepository.findById(orgId)
                .filter(Organization::isActive)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        String status = clientAccessRepository.findByOrganizationIdAndClientUserId(orgId, userId)
                .map(a -> a.getStatus().name()).orElse(null);
        return toPublicOrg(o, status);
    }

    // --- Client-to-Org Project Requests ---

    @Transactional(readOnly = true)
    public List<ClientRequestResponse> listMyRequests() {
        UUID userId = SecurityUtils.currentUserId();
        return requestRepository.findBySenderUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(r -> r.getRequestType() == ProjectRequestType.CLIENT_TO_ORG)
                .map(this::toRequestResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ClientRequestResponse getMyRequest(UUID requestId) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectRequest r = requestRepository.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Request not found"));
        if (!userId.equals(r.getSenderUserId())) {
            throw ApiException.forbidden("You do not have access to this project request");
        }
        return toRequestResponse(r);
    }

    @Transactional
    public ClientRequestResponse createRequest(CreateClientProjectRequest dto) {
        UUID userId = SecurityUtils.currentUserId();
        Organization org = organizationRepository.findById(dto.getOrganizationId())
                .filter(Organization::isActive)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));

        String combinedDesc = dto.getDescription();
        if (StringUtils.hasText(dto.getAdditionalRequirements())) {
            combinedDesc = (StringUtils.hasText(combinedDesc) ? combinedDesc + "\n\n" : "")
                    + "Additional Requirements: " + dto.getAdditionalRequirements().trim();
        }

        ProjectRequest req = ProjectRequest.builder()
                .requestType(ProjectRequestType.CLIENT_TO_ORG)
                .senderUserId(userId)
                .recipientOrganizationId(org.getId())
                .title(dto.getTitle().trim())
                .description(combinedDesc)
                .category(dto.getCategory())
                .expectedDeliverables(dto.getExpectedDeliverables())
                .priority(dto.getPriority() != null ? dto.getPriority() : Priority.MEDIUM)
                .proposedBudget(dto.getProposedBudget())
                .expectedStartDate(dto.getExpectedStartDate())
                .proposedDeadline(dto.getProposedDeadline())
                .status(ProjectRequestStatus.PENDING)
                .build();
        req = requestRepository.save(req);

        // Notify org admins and project managers
        final UUID reqId = req.getId();
        final String reqTitle = req.getTitle();
        orgMemberRepository.findByOrganizationId(org.getId()).stream()
                .filter(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN || m.getRole() == OrgRole.PROJECT_MANAGER || m.getRole() == OrgRole.CEO)
                .forEach(m -> notificationService.notify(org.getId(), m.getUserId(), userId,
                        NotificationType.PROJECT_REQUEST,
                        "New client project request: " + reqTitle,
                        "A client submitted a new project request for your organization.",
                        "PROJECT_REQUEST", reqId));

        auditService.log(org.getId(), userId, SecurityUtils.currentUser().getEmail(),
                "CLIENT_REQUEST_SUBMITTED", "PROJECT_REQUEST", req.getId(),
                "Submitted project request '" + req.getTitle() + "'", null);
        return toRequestResponse(req);
    }

    @Transactional
    public ClientRequestResponse cancelRequest(UUID requestId) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectRequest req = requestRepository.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Request not found"));
        if (!userId.equals(req.getSenderUserId())) {
            throw ApiException.forbidden("You can only cancel your own project requests");
        }
        if (req.getStatus() == ProjectRequestStatus.ACCEPTED || req.getStatus() == ProjectRequestStatus.REJECTED) {
            throw ApiException.badRequest("Cannot cancel a finalized request");
        }
        req.setStatus(ProjectRequestStatus.CANCELLED);
        req = requestRepository.save(req);
        return toRequestResponse(req);
    }

    // --- Received Proposals (Org-to-Client) ---

    @Transactional(readOnly = true)
    public List<ClientRequestResponse> listProposals() {
        return requestRepository.findByRecipientClientUserIdOrderByCreatedAtDesc(SecurityUtils.currentUserId())
                .stream().map(this::toRequestResponse).toList();
    }

    @Transactional(readOnly = true)
    public ClientRequestResponse getProposal(UUID proposalId) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectRequest p = requestRepository.findById(proposalId)
                .orElseThrow(() -> ApiException.notFound("Proposal not found"));
        if (!userId.equals(p.getRecipientClientUserId())) {
            throw ApiException.forbidden("You do not have access to this proposal");
        }
        return toRequestResponse(p);
    }

    @Transactional
    public ClientRequestResponse acceptProposal(UUID proposalId, ClientDecisionDto dto) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectRequest req = requestRepository.findById(proposalId)
                .orElseThrow(() -> ApiException.notFound("Proposal not found"));
        if (!userId.equals(req.getRecipientClientUserId())) {
            throw ApiException.forbidden("Only the recipient client can accept this proposal");
        }
        if (req.getStatus() == ProjectRequestStatus.ACCEPTED) {
            throw ApiException.conflict("Proposal already accepted");
        }
        if (req.getStatus() == ProjectRequestStatus.REJECTED || req.getStatus() == ProjectRequestStatus.CANCELLED) {
            throw ApiException.badRequest("Cannot accept a closed proposal");
        }

        UUID ownerOrgId = req.getSenderOrganizationId();
        String code = generateUniqueCode(ownerOrgId, req.getTitle());
        Project project = Project.builder()
                .organizationId(ownerOrgId)
                .clientUserId(userId)
                .name(req.getTitle())
                .code(code)
                .description(req.getDescription())
                .objectives(req.getObjectives())
                .priority(req.getPriority() != null ? req.getPriority() : Priority.MEDIUM)
                .status(ProjectStatus.ACCEPTED)
                .budget(req.getProposedBudget())
                .startDate(req.getExpectedStartDate())
                .deadline(req.getProposedDeadline())
                .progressPercent(0)
                .archived(false)
                .createdBy(req.getSenderUserId())
                .build();
        project = projectRepository.save(project);

        projectMemberRepository.save(ProjectMember.builder()
                .projectId(project.getId())
                .userId(req.getSenderUserId())
                .role(ProjectRole.PROJECT_MANAGER)
                .build());
        projectMemberRepository.save(ProjectMember.builder()
                .projectId(project.getId())
                .userId(userId)
                .role(ProjectRole.CLIENT)
                .build());

        req.setStatus(ProjectRequestStatus.ACCEPTED);
        req.setCreatedProjectId(project.getId());
        req.setReviewedBy(userId);
        req.setReviewedAt(Instant.now());
        if (dto != null && StringUtils.hasText(dto.getNote())) req.setReviewNote(dto.getNote().trim());
        req = requestRepository.save(req);

        notificationService.notify(ownerOrgId, req.getSenderUserId(), userId,
                NotificationType.PROJECT_REQUEST_UPDATED,
                "Client accepted proposal: " + req.getTitle(),
                "The client accepted your proposal. Project workspace '" + project.getName() + "' is ready.",
                "PROJECT", project.getId());

        auditService.log(ownerOrgId, userId, SecurityUtils.currentUser().getEmail(),
                "CLIENT_PROPOSAL_ACCEPTED", "PROJECT", project.getId(),
                "Client accepted proposal '" + req.getTitle() + "'", null);
        return toRequestResponse(req);
    }

    @Transactional
    public ClientRequestResponse rejectProposal(UUID proposalId, ClientDecisionDto dto) {
        return transitionProposal(proposalId, ProjectRequestStatus.REJECTED, "CLIENT_PROPOSAL_REJECTED", dto);
    }

    @Transactional
    public ClientRequestResponse requestProposalChanges(UUID proposalId, ClientDecisionDto dto) {
        return transitionProposal(proposalId, ProjectRequestStatus.CHANGES_REQUESTED, "CLIENT_PROPOSAL_CHANGES", dto);
    }

    // --- Linked Projects & Progress ---

    @Transactional(readOnly = true)
    public List<ClientProjectSummary> listProjects() {
        UUID userId = SecurityUtils.currentUserId();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return loadClientProjects(userId).stream().map(p -> toProjectSummary(p, today)).toList();
    }

    @Transactional(readOnly = true)
    public ClientProjectDetail getProjectDetail(UUID projectId) {
        UUID userId = SecurityUtils.currentUserId();
        Project p = requireLinkedProject(projectId, userId);
        Organization org = organizationRepository.findById(p.getOrganizationId()).orElse(null);
        List<ClientMilestoneItem> milestones = milestoneRepository
                .findByProjectIdOrderByDueDateAscCreatedAtAsc(projectId).stream()
                .map(this::toMilestoneItem).toList();
        List<ClientDeliverableItem> deliverables = deliverableRepository
                .findByProjectIdOrderByCreatedAtDesc(projectId).stream()
                .map(this::toDeliverableItem).toList();
        List<ClientFileItem> files = loadFilesForProjects(List.of(p));
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        return ClientProjectDetail.builder()
                .id(p.getId())
                .organizationId(p.getOrganizationId())
                .organizationName(org != null ? org.getName() : "")
                .name(p.getName())
                .code(p.getCode())
                .description(p.getDescription())
                .status(p.getStatus())
                .priority(p.getPriority())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .progressPercent(p.getProgressPercent())
                .projectManagerName(resolvePmName(p.getId()))
                .milestones(milestones)
                .deliverables(deliverables)
                .files(files)
                .overdue(isProjectOverdue(p, today))
                .build();
    }

    @Transactional(readOnly = true)
    public ClientProgressResponse getProjectProgress(UUID projectId) {
        UUID userId = SecurityUtils.currentUserId();
        Project p = requireLinkedProject(projectId, userId);
        List<ClientMilestoneItem> milestones = milestoneRepository
                .findByProjectIdOrderByDueDateAscCreatedAtAsc(projectId).stream()
                .map(this::toMilestoneItem).toList();
        List<ProjectDeliverable> deliverables = deliverableRepository.findByProjectIdOrderByCreatedAtDesc(projectId);
        long completedMs = milestones.stream().filter(m -> m.getStatus() == MilestoneStatus.COMPLETED).count();
        long approvedDel = deliverables.stream().filter(d -> d.getReviewStatus() == ReviewStatus.APPROVED).count();

        return ClientProgressResponse.builder()
                .projectId(p.getId())
                .projectName(p.getName())
                .status(p.getStatus())
                .progressPercent(p.getProgressPercent())
                .totalMilestones(milestones.size())
                .completedMilestones(completedMs)
                .totalDeliverables(deliverables.size())
                .approvedDeliverables(approvedDel)
                .deadline(p.getDeadline())
                .overdue(isProjectOverdue(p, LocalDate.now(ZoneOffset.UTC)))
                .milestones(milestones)
                .build();
    }

    // --- Deliverables & Reviews ---

    @Transactional(readOnly = true)
    public List<ClientDeliverableItem> listProjectDeliverables(UUID projectId) {
        requireLinkedProject(projectId, SecurityUtils.currentUserId());
        return deliverableRepository.findByProjectIdOrderByCreatedAtDesc(projectId).stream()
                .map(this::toDeliverableItem).toList();
    }

    @Transactional(readOnly = true)
    public List<ClientDeliverableItem> listAllDeliverables() {
        List<UUID> projectIds = loadClientProjects(SecurityUtils.currentUserId()).stream().map(Project::getId).toList();
        if (projectIds.isEmpty()) return List.of();
        return deliverableRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds).stream()
                .map(this::toDeliverableItem).toList();
    }

    @Transactional
    public ClientDeliverableItem approveDeliverable(UUID deliverableId, ClientDecisionDto dto) {
        return reviewClientDeliverable(deliverableId, ReviewStatus.APPROVED, "CLIENT_DELIVERABLE_APPROVED", dto);
    }

    @Transactional
    public ClientDeliverableItem requestDeliverableRevision(UUID deliverableId, ClientDecisionDto dto) {
        return reviewClientDeliverable(deliverableId, ReviewStatus.REVISION_REQUIRED, "CLIENT_DELIVERABLE_REVISION", dto);
    }

    // --- Files & Meetings ---

    @Transactional(readOnly = true)
    public List<ClientFileItem> listAuthorizedFiles() {
        List<Project> projects = loadClientProjects(SecurityUtils.currentUserId());
        return loadFilesForProjects(projects);
    }

    @Transactional(readOnly = true)
    public DownloadedAttachment downloadFile(UUID taskId, UUID attachmentId) {
        Task task = taskRepository.findById(taskId).orElseThrow(() -> ApiException.notFound("File not found"));
        requireLinkedProject(task.getProjectId(), SecurityUtils.currentUserId());
        TaskAttachment att = attachmentRepository.findById(attachmentId)
                .filter(a -> a.getTaskId().equals(taskId))
                .orElseThrow(() -> ApiException.notFound("Attachment not found"));
        return new DownloadedAttachment(att, fileStorageService.load(att.getStorageKey()));
    }

    @Transactional(readOnly = true)
    public List<ClientMeetingItem> listMeetings() {
        UUID userId = SecurityUtils.currentUserId();
        List<UUID> projectIds = loadClientProjects(userId).stream().map(Project::getId).toList();
        return loadMeetingsForClient(userId, projectIds);
    }

    // --- Project Messages (reusing existing ChatRoom / ChatMessage tables) ---

    @Transactional(readOnly = true)
    public List<ClientMessageItem> listProjectMessages(UUID projectId) {
        requireLinkedProject(projectId, SecurityUtils.currentUserId());
        ChatRoom room = chatRoomRepository.findByProjectId(projectId).orElse(null);
        if (room == null) return List.of();
        List<ChatMessage> messages = chatMessageRepository.findTop100ByRoomIdOrderByCreatedAtDesc(room.getId());
        Map<UUID, User> users = userRepository.findAllById(
                        messages.stream().map(ChatMessage::getSenderId).filter(Objects::nonNull).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        List<ChatMessage> ordered = new ArrayList<>(messages);
        Collections.reverse(ordered);
        return ordered.stream().map(m -> {
            User s = m.getSenderId() != null ? users.get(m.getSenderId()) : null;
            return new ClientMessageItem(m.getId(), m.getRoomId(), s != null ? s.getFullName() : "Member", m.getContent(), m.getCreatedAt());
        }).toList();
    }

    @Transactional
    public ClientMessageItem sendProjectMessage(UUID projectId, SendClientMessageRequest req) {
        UUID userId = SecurityUtils.currentUserId();
        Project p = requireLinkedProject(projectId, userId);
        ChatRoom room = chatRoomRepository.findByProjectId(projectId)
                .orElseGet(() -> chatRoomRepository.save(ChatRoom.builder()
                        .organizationId(p.getOrganizationId())
                        .projectId(projectId)
                        .name(p.getName() + " Chat")
                        .type(ChatRoomType.PROJECT)
                        .createdBy(userId)
                        .build()));
        ChatMessage saved = chatMessageRepository.save(ChatMessage.builder()
                .roomId(room.getId())
                .senderId(userId)
                .content(req.getContent().trim())
                .messageType(MessageType.TEXT)
                .build());
        User sender = userRepository.findById(userId).orElse(null);
        return new ClientMessageItem(saved.getId(), saved.getRoomId(),
                sender != null ? sender.getFullName() : "Client", saved.getContent(), saved.getCreatedAt());
    }

    // --- Profile ---

    @Transactional(readOnly = true)
    public ClientProfileResponse getProfile() {
        User u = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.notFound("User not found"));
        return ClientProfileResponse.builder()
                .id(u.getId())
                .email(u.getEmail())
                .fullName(u.getFullName())
                .role(u.getRole())
                .phoneNumber(u.getPhoneNumber())
                .companyName(u.getCompanyName())
                .country(u.getCountry())
                .themePreference(u.getThemePreference())
                .emailVerified(u.isEmailVerified())
                .authProvider(u.getAuthProvider() != null ? u.getAuthProvider().name() : "LOCAL")
                .lastLoginAt(u.getLastLoginAt())
                .build();
    }

    @Transactional
    public ClientProfileResponse updateProfile(UpdateClientProfileRequest req) {
        User u = userRepository.findById(SecurityUtils.currentUserId())
                .orElseThrow(() -> ApiException.notFound("User not found"));
        if (StringUtils.hasText(req.getFullName())) u.setFullName(req.getFullName().trim());
        if (req.getPhoneNumber() != null) u.setPhoneNumber(req.getPhoneNumber().trim());
        if (req.getCompanyName() != null) u.setCompanyName(req.getCompanyName().trim());
        if (req.getCountry() != null) u.setCountry(req.getCountry().trim());
        if (StringUtils.hasText(req.getThemePreference())) {
            String t = req.getThemePreference().trim().toLowerCase();
            if ("light".equals(t) || "dark".equals(t)) u.setThemePreference(t);
        }
        userRepository.save(u);
        return getProfile();
    }

    // --- Helpers ---

    private ClientRequestResponse transitionProposal(UUID proposalId, ProjectRequestStatus next, String action, ClientDecisionDto dto) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectRequest req = requestRepository.findById(proposalId)
                .orElseThrow(() -> ApiException.notFound("Proposal not found"));
        if (!userId.equals(req.getRecipientClientUserId())) {
            throw ApiException.forbidden("Only the recipient client can respond to this proposal");
        }
        if (req.getStatus() == ProjectRequestStatus.ACCEPTED || req.getStatus() == ProjectRequestStatus.REJECTED) {
            throw ApiException.badRequest("Proposal is already finalized");
        }
        req.setStatus(next);
        req.setReviewedBy(userId);
        req.setReviewedAt(Instant.now());
        if (dto != null && StringUtils.hasText(dto.getNote())) req.setReviewNote(dto.getNote().trim());
        req = requestRepository.save(req);

        notificationService.notify(req.getSenderOrganizationId(), req.getSenderUserId(), userId,
                NotificationType.PROJECT_REQUEST_UPDATED,
                "Proposal " + next + ": " + req.getTitle(),
                StringUtils.hasText(req.getReviewNote()) ? req.getReviewNote() : "Client updated proposal status.",
                "PROJECT_REQUEST", req.getId());
        auditService.log(req.getSenderOrganizationId(), userId, SecurityUtils.currentUser().getEmail(),
                action, "PROJECT_REQUEST", req.getId(), "Set proposal status to " + next, null);
        return toRequestResponse(req);
    }

    private ClientDeliverableItem reviewClientDeliverable(UUID deliverableId, ReviewStatus decision, String action, ClientDecisionDto dto) {
        UUID userId = SecurityUtils.currentUserId();
        ProjectDeliverable d = deliverableRepository.findById(deliverableId)
                .orElseThrow(() -> ApiException.notFound("Deliverable not found"));
        Project p = requireLinkedProject(d.getProjectId(), userId);

        d.setReviewStatus(decision);
        d.setReviewedBy(userId);
        d.setReviewedAt(Instant.now());
        d.setReviewComment(dto != null && StringUtils.hasText(dto.getNote()) ? dto.getNote().trim() : null);
        d = deliverableRepository.save(d);

        reviewRepository.save(ProjectReview.builder()
                .organizationId(p.getOrganizationId())
                .projectId(p.getId())
                .deliverableId(d.getId())
                .reviewerId(userId)
                .decision(decision)
                .comment(d.getReviewComment())
                .build());

        final String deliverableTitle = d.getTitle();
        final String reviewComment = d.getReviewComment();
        projectMemberRepository.findByProjectId(p.getId()).stream()
                .filter(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER)
                .forEach(pm -> notificationService.notify(p.getOrganizationId(), pm.getUserId(), userId,
                        decision == ReviewStatus.APPROVED ? NotificationType.TASK_APPROVED : NotificationType.TASK_REVISION_REQUIRED,
                        "Client " + decision + ": " + deliverableTitle,
                        StringUtils.hasText(reviewComment) ? reviewComment : "Client reviewed deliverable.",
                        "PROJECT", p.getId()));

        auditService.log(p.getOrganizationId(), userId, SecurityUtils.currentUser().getEmail(),
                action, "PROJECT", p.getId(), "Deliverable '" + d.getTitle() + "' -> " + decision, null);
        return toDeliverableItem(d);
    }

    private List<Project> loadClientProjects(UUID userId) {
        Set<UUID> projectIds = new HashSet<>();
        projectMemberRepository.findByUserId(userId).forEach(pm -> projectIds.add(pm.getProjectId()));
        List<Project> byClient = projectRepository.findAll().stream()
                .filter(p -> !p.isArchived() && (userId.equals(p.getClientUserId()) || projectIds.contains(p.getId())))
                .sorted(Comparator.comparing(Project::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        return byClient;
    }

    private Project requireLinkedProject(UUID projectId, UUID userId) {
        Project p = projectRepository.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found"));
        boolean isMember = projectMemberRepository.existsByProjectIdAndUserId(projectId, userId);
        if (!userId.equals(p.getClientUserId()) && !isMember && !SecurityUtils.isSuperAdmin()) {
            throw ApiException.forbidden("You do not have access to this project");
        }
        return p;
    }

    private List<ClientFileItem> loadFilesForProjects(List<Project> projects) {
        if (projects.isEmpty()) return List.of();
        Map<UUID, Project> projectMap = projects.stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        List<Task> tasks = taskRepository.findByProjectIdIn(new ArrayList<>(projectMap.keySet()));
        if (tasks.isEmpty()) return List.of();
        Map<UUID, Task> taskMap = tasks.stream().collect(Collectors.toMap(Task::getId, Function.identity()));
        return attachmentRepository.findByTaskIdInOrderByCreatedAtDesc(new ArrayList<>(taskMap.keySet())).stream()
                .map(a -> {
                    Task t = taskMap.get(a.getTaskId());
                    Project p = t != null ? projectMap.get(t.getProjectId()) : null;
                    return new ClientFileItem(a.getId(), a.getTaskId(), p != null ? p.getId() : null,
                            p != null ? p.getName() : "Project", a.getFileName(), a.getContentType(), a.getFileSize(), a.getCreatedAt());
                }).toList();
    }

    private List<ClientMeetingItem> loadMeetingsForClient(UUID userId, List<UUID> projectIds) {
        Set<UUID> seen = new HashSet<>();
        List<ProjectMeeting> raw = new ArrayList<>();
        meetingRepository.findByClientUserIdOrderByScheduledAtAsc(userId).forEach(m -> {
            if (seen.add(m.getId())) raw.add(m);
        });
        if (!projectIds.isEmpty()) {
            meetingRepository.findByProjectIdInOrderByScheduledAtAsc(projectIds).forEach(m -> {
                if (seen.add(m.getId())) raw.add(m);
            });
        }
        raw.sort(Comparator.comparing(ProjectMeeting::getScheduledAt));
        return raw.stream().map(m -> {
            String projName = m.getProjectId() != null ? projectRepository.findById(m.getProjectId()).map(Project::getName).orElse(null) : null;
            String orgName = organizationRepository.findById(m.getOrganizationId()).map(Organization::getName).orElse("");
            return new ClientMeetingItem(m.getId(), m.getProjectId(), projName, orgName, m.getTitle(),
                    m.getDescription(), m.getMeetingUrl(), m.getScheduledAt(), m.getDurationMinutes(), m.getStatus());
        }).toList();
    }

    private PublicOrganizationItem toPublicOrg(Organization o, String accessStatus) {
        return PublicOrganizationItem.builder()
                .id(o.getId())
                .name(o.getName())
                .slug(o.getSlug())
                .description(o.getDescription())
                .organizationType(o.getOrganizationType())
                .country(o.getCountry())
                .city(o.getCity())
                .website(o.getWebsite())
                .logoUrl(o.getLogoUrl())
                .verificationStatus(o.getVerificationStatus())
                .myAccessStatus(accessStatus)
                .build();
    }

    private ClientRequestResponse toRequestResponse(ProjectRequest r) {
        UUID orgId = r.getRequestType() == ProjectRequestType.CLIENT_TO_ORG
                ? r.getRecipientOrganizationId() : r.getSenderOrganizationId();
        String orgName = orgId != null ? organizationRepository.findById(orgId).map(Organization::getName).orElse("") : "";
        return ClientRequestResponse.builder()
                .id(r.getId())
                .requestType(r.getRequestType())
                .organizationId(orgId)
                .organizationName(orgName)
                .title(r.getTitle())
                .description(r.getDescription())
                .category(r.getCategory())
                .expectedDeliverables(r.getExpectedDeliverables())
                .priority(r.getPriority())
                .proposedBudget(r.getProposedBudget())
                .expectedStartDate(r.getExpectedStartDate())
                .proposedDeadline(r.getProposedDeadline())
                .status(r.getStatus())
                .reviewNote(r.getReviewNote())
                .createdProjectId(r.getCreatedProjectId())
                .createdAt(r.getCreatedAt())
                .updatedAt(r.getUpdatedAt())
                .build();
    }

    private ClientProjectSummary toProjectSummary(Project p, LocalDate today) {
        String orgName = organizationRepository.findById(p.getOrganizationId()).map(Organization::getName).orElse("");
        List<ProjectDeliverable> dlvs = deliverableRepository.findByProjectIdOrderByCreatedAtDesc(p.getId());
        return ClientProjectSummary.builder()
                .id(p.getId())
                .organizationId(p.getOrganizationId())
                .organizationName(orgName)
                .name(p.getName())
                .code(p.getCode())
                .description(p.getDescription())
                .status(p.getStatus())
                .priority(p.getPriority())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .progressPercent(p.getProgressPercent())
                .projectManagerName(resolvePmName(p.getId()))
                .milestoneCount(milestoneRepository.countByProjectId(p.getId()))
                .completedMilestoneCount(milestoneRepository.countByProjectIdAndStatus(p.getId(), MilestoneStatus.COMPLETED))
                .deliverableCount(dlvs.size())
                .approvedDeliverableCount(dlvs.stream().filter(d -> d.getReviewStatus() == ReviewStatus.APPROVED).count())
                .overdue(isProjectOverdue(p, today))
                .build();
    }

    private ClientMilestoneItem toMilestoneItem(Milestone m) {
        return new ClientMilestoneItem(m.getId(), m.getTitle(), m.getDescription(), m.getDueDate(), m.getStatus(), m.isMandatory(), m.getCompletedAt());
    }

    private ClientDeliverableItem toDeliverableItem(ProjectDeliverable d) {
        String projName = projectRepository.findById(d.getProjectId()).map(Project::getName).orElse("Project");
        List<ClientReviewHistoryItem> reviews = reviewRepository.findByDeliverableIdOrderByCreatedAtDesc(d.getId()).stream()
                .map(r -> new ClientReviewHistoryItem(
                        r.getId(),
                        r.getReviewerId() != null ? userRepository.findById(r.getReviewerId()).map(User::getFullName).orElse("Reviewer") : "Reviewer",
                        r.getDecision(), r.getComment(), r.getCreatedAt()))
                .toList();
        return new ClientDeliverableItem(d.getId(), d.getProjectId(), projName, d.getTitle(), d.getDescription(),
                d.getSubmissionNote(), d.getReviewStatus(), d.getSubmittedAt(), d.getReviewedAt(), d.getReviewComment(), reviews);
    }

    private String resolvePmName(UUID projectId) {
        return projectMemberRepository.findByProjectId(projectId).stream()
                .filter(pm -> pm.getRole() == ProjectRole.PROJECT_MANAGER)
                .findFirst()
                .flatMap(pm -> userRepository.findById(pm.getUserId()).map(User::getFullName))
                .orElse("Assigned PM");
    }

    private String generateUniqueCode(UUID orgId, String title) {
        String base = title.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        if (base.length() > 6) base = base.substring(0, 6);
        if (base.isBlank()) base = "CLN";
        String candidate = base + "-" + (100 + new Random().nextInt(899));
        while (projectRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, candidate)) {
            candidate = base + "-" + (100 + new Random().nextInt(899));
        }
        return candidate;
    }

    private boolean isProjectOverdue(Project p, LocalDate today) {
        return p.getDeadline() != null
                && p.getDeadline().isBefore(today)
                && p.getStatus() != ProjectStatus.COMPLETED
                && p.getStatus() != ProjectStatus.CANCELLED
                && p.getStatus() != ProjectStatus.ARCHIVED;
    }
}
