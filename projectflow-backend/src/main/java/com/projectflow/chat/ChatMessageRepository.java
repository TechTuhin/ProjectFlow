package com.projectflow.chat;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {
    Page<ChatMessage> findByRoomIdOrderByCreatedAtDesc(UUID roomId, Pageable pageable);
    List<ChatMessage> findTop100ByRoomIdOrderByCreatedAtDesc(UUID roomId);
    long countByRoomIdAndCreatedAtAfter(UUID roomId, Instant after);
    long countByRoomId(UUID roomId);
}
