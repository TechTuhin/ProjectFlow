package com.projectflow.chat;

import com.projectflow.common.Enums.ChatRoomType;
import com.projectflow.common.Enums.MessageType;
import com.projectflow.common.Enums.OrgRole;
import com.projectflow.common.Enums.Role;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.organization.OrganizationAccessService;
import com.projectflow.organization.OrganizationMember;
import com.projectflow.organization.OrganizationMemberRepository;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectMember;
import com.projectflow.project.ProjectMemberRepository;
import com.projectflow.project.ProjectRepository;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChatService {

    private final ChatRoomRepository roomRepository;
    private final ChatRoomMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;
    private final OrganizationAccessService orgAccessService;
    private final OrganizationMemberRepository orgMemberRepository;
    private final PresenceService presenceService;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional(readOnly = true)
    public List<ChatRoomResponse> listRooms(UUID orgId) {
        orgAccessService.requireMembership(orgId);
        UUID userId = SecurityUtils.currentUserId();

        // Ensure project rooms exist for projects user belongs to (or all org projects if admin/manager)
        List<ChatRoom> orgRooms = roomRepository.findByOrganizationId(orgId);
        return orgRooms.stream()
                .filter(room -> canAccessRoom(room, userId))
                .map(room -> toRoomResponse(room, userId))
                .sorted(Comparator.comparing(ChatRoomResponse::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public ChatRoomResponse getOrCreateDirectRoom(UUID orgId, UUID otherUserId) {
        orgAccessService.requireMembership(orgId);
        UUID me = SecurityUtils.currentUserId();
        if (me.equals(otherUserId)) {
            throw ApiException.badRequest("Cannot create a direct chat with yourself");
        }
        if (!orgAccessService.isMember(orgId, otherUserId)) {
            throw ApiException.badRequest("Target user is not a member of this organization");
        }
        User other = userRepository.findById(otherUserId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
        User current = userRepository.findById(me).orElseThrow();

        String directKey = buildDirectKey(me, otherUserId);
        ChatRoom room = roomRepository.findByOrganizationIdAndDirectKey(orgId, directKey)
                .orElseGet(() -> {
                    ChatRoom created = roomRepository.save(ChatRoom.builder()
                            .organizationId(orgId)
                            .name(current.getFullName() + " & " + other.getFullName())
                            .type(ChatRoomType.DIRECT)
                            .directKey(directKey)
                            .createdBy(me)
                            .build());
                    memberRepository.save(ChatRoomMember.builder().roomId(created.getId()).userId(me).lastReadAt(Instant.now()).build());
                    memberRepository.save(ChatRoomMember.builder().roomId(created.getId()).userId(otherUserId).build());
                    return created;
                });

        return toRoomResponse(room, me);
    }

    @Transactional
    public ChatRoomResponse getOrCreateProjectRoom(UUID projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        orgAccessService.requireMembership(project.getOrganizationId());
        UUID me = SecurityUtils.currentUserId();

        ChatRoom room = roomRepository.findByProjectId(projectId)
                .orElseGet(() -> roomRepository.save(ChatRoom.builder()
                        .organizationId(project.getOrganizationId())
                        .projectId(projectId)
                        .name("# " + project.getName())
                        .type(ChatRoomType.PROJECT)
                        .createdBy(me)
                        .build()));

        // Sync membership for current user if allowed
        if (!memberRepository.existsByRoomIdAndUserId(room.getId(), me)) {
            memberRepository.save(ChatRoomMember.builder().roomId(room.getId()).userId(me).lastReadAt(Instant.now()).build());
        }
        return toRoomResponse(room, me);
    }

    @Transactional(readOnly = true)
    public PageResponse<ChatMessageResponse> listMessages(UUID roomId, Pageable pageable) {
        ChatRoom room = requireRoomAccess(roomId, SecurityUtils.currentUserId());
        Page<ChatMessage> page = messageRepository.findByRoomIdOrderByCreatedAtDesc(room.getId(), pageable);
        Map<UUID, User> senders = userRepository.findAllById(
                        page.getContent().stream().map(ChatMessage::getSenderId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return PageResponse.from(page.map(m -> toMessageResponse(m, senders.get(m.getSenderId()))));
    }

    @Transactional
    public ChatMessageResponse sendMessage(UUID roomId, UUID senderId, String content) {
        ChatRoom room = requireRoomAccess(roomId, senderId);
        User sender = userRepository.findById(senderId)
                .orElseThrow(() -> ApiException.unauthorized("Sender not found"));

        ChatMessage msg = messageRepository.save(ChatMessage.builder()
                .roomId(room.getId())
                .senderId(senderId)
                .content(content.trim())
                .messageType(MessageType.TEXT)
                .build());

        // Update sender's lastReadAt
        memberRepository.findByRoomIdAndUserId(roomId, senderId).ifPresentOrElse(
                m -> { m.setLastReadAt(Instant.now()); memberRepository.save(m); },
                () -> memberRepository.save(ChatRoomMember.builder().roomId(roomId).userId(senderId).lastReadAt(Instant.now()).build())
        );

        ChatMessageResponse response = toMessageResponse(msg, sender);
        messagingTemplate.convertAndSend("/topic/rooms/" + roomId, response);
        return response;
    }

    @Transactional
    public void markRoomRead(UUID roomId, UUID userId) {
        requireRoomAccess(roomId, userId);
        Instant now = Instant.now();
        memberRepository.findByRoomIdAndUserId(roomId, userId).ifPresentOrElse(
                m -> { m.setLastReadAt(now); memberRepository.save(m); },
                () -> memberRepository.save(ChatRoomMember.builder().roomId(roomId).userId(userId).lastReadAt(now).build())
        );
        messagingTemplate.convertAndSend("/topic/rooms/" + roomId + "/read",
                new ReadReceiptEvent(roomId, userId, now));
    }

    public void broadcastTyping(UUID roomId, UUID userId, String fullName, boolean typing) {
        messagingTemplate.convertAndSend("/topic/rooms/" + roomId + "/typing",
                new TypingEvent(roomId, userId, fullName, typing));
    }

    @Transactional(readOnly = true)
    public List<ChatMessage> getRecentMessagesForAi(UUID roomId) {
        requireRoomAccess(roomId, SecurityUtils.currentUserId());
        return messageRepository.findTop100ByRoomIdOrderByCreatedAtDesc(roomId);
    }

    @Transactional(readOnly = true)
    public Set<UUID> getOnlineUserIds(UUID orgId) {
        orgAccessService.requireMembership(orgId);
        Set<UUID> orgUserIds = orgMemberRepository.findByOrganizationId(orgId).stream()
                .map(OrganizationMember::getUserId)
                .collect(Collectors.toSet());
        return presenceService.getOnlineUsers().stream()
                .filter(orgUserIds::contains)
                .collect(Collectors.toSet());
    }

    private ChatRoom requireRoomAccess(UUID roomId, UUID userId) {
        ChatRoom room = roomRepository.findById(roomId)
                .orElseThrow(() -> ApiException.notFound("Chat room not found"));
        if (!canAccessRoom(room, userId)) {
            throw ApiException.forbidden("You do not have access to this chat room");
        }
        return room;
    }

    private boolean canAccessRoom(ChatRoom room, UUID userId) {
        if (room.getType() == ChatRoomType.DIRECT) {
            return memberRepository.existsByRoomIdAndUserId(room.getId(), userId);
        }
        if (room.getProjectId() != null) {
            if (memberRepository.existsByRoomIdAndUserId(room.getId(), userId)) return true;
            if (projectMemberRepository.existsByProjectIdAndUserId(room.getProjectId(), userId)) return true;
            boolean isSuperAdmin = userRepository.findById(userId)
                    .map(u -> u.getRole() == Role.SUPER_ADMIN)
                    .orElse(false);
            if (isSuperAdmin) return true;
            return orgMemberRepository.findByOrganizationIdAndUserId(room.getOrganizationId(), userId)
                    .map(m -> m.getRole() == OrgRole.ORGANIZATION_ADMIN || m.getRole() == OrgRole.PROJECT_MANAGER)
                    .orElse(false);
        }
        return orgAccessService.isMember(room.getOrganizationId(), userId);
    }

    private ChatRoomResponse toRoomResponse(ChatRoom room, UUID viewerId) {
        List<ChatRoomMember> members = memberRepository.findByRoomId(room.getId());
        Instant lastReadAt = members.stream()
                .filter(m -> m.getUserId().equals(viewerId))
                .map(ChatRoomMember::getLastReadAt)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(Instant.EPOCH);
        long unread = messageRepository.countByRoomIdAndCreatedAtAfter(room.getId(), lastReadAt);

        List<UUID> participantIds = room.getType() == ChatRoomType.PROJECT && room.getProjectId() != null
                ? projectMemberRepository.findByProjectId(room.getProjectId()).stream().map(ProjectMember::getUserId).toList()
                : members.stream().map(ChatRoomMember::getUserId).toList();

        boolean otherOnline = participantIds.stream()
                .filter(id -> !id.equals(viewerId))
                .anyMatch(presenceService::isOnline);

        return ChatRoomResponse.builder()
                .id(room.getId())
                .organizationId(room.getOrganizationId())
                .projectId(room.getProjectId())
                .name(room.getName())
                .type(room.getType())
                .unreadCount(unread)
                .online(otherOnline)
                .participantIds(participantIds)
                .createdAt(room.getCreatedAt())
                .build();
    }

    private ChatMessageResponse toMessageResponse(ChatMessage m, User sender) {
        return ChatMessageResponse.builder()
                .id(m.getId())
                .roomId(m.getRoomId())
                .senderId(m.getSenderId())
                .senderName(sender != null ? sender.getFullName() : "Unknown")
                .senderEmail(sender != null ? sender.getEmail() : "")
                .content(m.getContent())
                .messageType(m.getMessageType())
                .createdAt(m.getCreatedAt())
                .build();
    }

    private String buildDirectKey(UUID a, UUID b) {
        String s1 = a.toString();
        String s2 = b.toString();
        return s1.compareTo(s2) < 0 ? s1 + ":" + s2 : s2 + ":" + s1;
    }

    // --- DTOs ---

    @Data
    public static class DirectRoomRequest {
        @NotNull
        private UUID otherUserId;
    }

    @Data
    public static class SendMessageRequest {
        @NotBlank
        @Size(max = 4000)
        private String content;
    }

    @Data
    public static class TypingPayload {
        private boolean typing;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChatRoomResponse {
        private UUID id;
        private UUID organizationId;
        private UUID projectId;
        private String name;
        private ChatRoomType type;
        private long unreadCount;
        private boolean online;
        private List<UUID> participantIds;
        private Instant createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChatMessageResponse {
        private UUID id;
        private UUID roomId;
        private UUID senderId;
        private String senderName;
        private String senderEmail;
        private String content;
        private MessageType messageType;
        private Instant createdAt;
    }

    @Data
    @AllArgsConstructor
    public static class TypingEvent {
        private UUID roomId;
        private UUID userId;
        private String fullName;
        private boolean typing;
    }

    @Data
    @AllArgsConstructor
    public static class ReadReceiptEvent {
        private UUID roomId;
        private UUID userId;
        private Instant readAt;
    }
}
