package com.projectflow.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatRoomMemberRepository extends JpaRepository<ChatRoomMember, UUID> {
    List<ChatRoomMember> findByRoomId(UUID roomId);
    List<ChatRoomMember> findByUserId(UUID userId);
    Optional<ChatRoomMember> findByRoomIdAndUserId(UUID roomId, UUID userId);
    boolean existsByRoomIdAndUserId(UUID roomId, UUID userId);
}
