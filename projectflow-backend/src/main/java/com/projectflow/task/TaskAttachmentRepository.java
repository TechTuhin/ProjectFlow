package com.projectflow.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TaskAttachmentRepository extends JpaRepository<TaskAttachment, UUID> {
    List<TaskAttachment> findByTaskIdOrderByCreatedAtDesc(UUID taskId);
    List<TaskAttachment> findByTaskIdInOrderByCreatedAtDesc(List<UUID> taskIds);
    long countByTaskId(UUID taskId);
}
