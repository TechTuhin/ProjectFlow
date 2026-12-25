package com.projectflow.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatRoomRepository extends JpaRepository<ChatRoom, UUID> {
    Optional<ChatRoom> findByOrganizationIdAndDirectKey(UUID organizationId, String directKey);
    Optional<ChatRoom> findByProjectId(UUID projectId);
    List<ChatRoom> findByOrganizationId(UUID organizationId);
}
