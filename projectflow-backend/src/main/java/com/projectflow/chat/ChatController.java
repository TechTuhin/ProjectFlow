package com.projectflow.chat;

import com.projectflow.chat.ChatService.*;
import com.projectflow.common.ApiResponse;
import com.projectflow.common.PageResponse;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "Chat", description = "Real-time direct & project chat rooms via REST + STOMP WebSocket")
public class ChatController {

    private final ChatService chatService;

    @GetMapping("/organizations/{orgId}/chat/rooms")
    @Operation(summary = "List accessible chat rooms in organization")
    public ApiResponse<List<ChatRoomResponse>> listRooms(@PathVariable UUID orgId) {
        return ApiResponse.ok(chatService.listRooms(orgId));
    }

    @PostMapping("/organizations/{orgId}/chat/direct")
    @Operation(summary = "Get or create a direct message room with another member")
    public ApiResponse<ChatRoomResponse> directRoom(
            @PathVariable UUID orgId, @Valid @RequestBody DirectRoomRequest request) {
        return ApiResponse.ok(chatService.getOrCreateDirectRoom(orgId, request.getOtherUserId()));
    }

    @PostMapping("/projects/{projectId}/chat")
    @Operation(summary = "Get or create a project group chat room")
    public ApiResponse<ChatRoomResponse> projectRoom(@PathVariable UUID projectId) {
        return ApiResponse.ok(chatService.getOrCreateProjectRoom(projectId));
    }

    @GetMapping("/chat/rooms/{roomId}/messages")
    @Operation(summary = "Fetch paginated chat message history")
    public ApiResponse<PageResponse<ChatMessageResponse>> messages(
            @PathVariable UUID roomId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return ApiResponse.ok(chatService.listMessages(roomId, PageRequest.of(page, Math.min(size, 100))));
    }

    @PostMapping("/chat/rooms/{roomId}/messages")
    @Operation(summary = "Send a chat message (also broadcasts over WebSocket STOMP)")
    public ApiResponse<ChatMessageResponse> sendMessage(
            @PathVariable UUID roomId, @Valid @RequestBody SendMessageRequest request) {
        return ApiResponse.ok(chatService.sendMessage(roomId, SecurityUtils.currentUserId(), request.getContent()));
    }

    @PostMapping("/chat/rooms/{roomId}/read")
    @Operation(summary = "Mark all messages in a room as read")
    public ApiResponse<Void> markRead(@PathVariable UUID roomId) {
        chatService.markRoomRead(roomId, SecurityUtils.currentUserId());
        return ApiResponse.message("Marked as read");
    }

    @GetMapping("/organizations/{orgId}/chat/online")
    @Operation(summary = "Get IDs of currently online users")
    public ApiResponse<Set<UUID>> onlineUsers(@PathVariable UUID orgId) {
        return ApiResponse.ok(chatService.getOnlineUserIds(orgId));
    }

    // --- STOMP WebSocket Handlers ---

    @MessageMapping("/rooms/{roomId}/send")
    public void wsSendMessage(@DestinationVariable UUID roomId,
                              @Payload SendMessageRequest payload,
                              Principal principal) {
        CustomUserDetails user = extractUser(principal);
        if (user != null && payload.getContent() != null && !payload.getContent().isBlank()) {
            chatService.sendMessage(roomId, user.getId(), payload.getContent());
        }
    }

    @MessageMapping("/rooms/{roomId}/typing")
    public void wsTyping(@DestinationVariable UUID roomId,
                         @Payload TypingPayload payload,
                         Principal principal) {
        CustomUserDetails user = extractUser(principal);
        if (user != null) {
            chatService.broadcastTyping(roomId, user.getId(), user.getFullName(), payload.isTyping());
        }
    }

    @MessageMapping("/rooms/{roomId}/read")
    public void wsRead(@DestinationVariable UUID roomId, Principal principal) {
        CustomUserDetails user = extractUser(principal);
        if (user != null) {
            chatService.markRoomRead(roomId, user.getId());
        }
    }

    private CustomUserDetails extractUser(Principal principal) {
        if (principal instanceof UsernamePasswordAuthenticationToken token
                && token.getPrincipal() instanceof CustomUserDetails details) {
            return details;
        }
        return null;
    }
}
