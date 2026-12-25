package com.projectflow.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SubtaskRepository extends JpaRepository<Subtask, UUID> {
    List<Subtask> findByTaskIdOrderByPositionAscCreatedAtAsc(UUID taskId);
    long countByTaskId(UUID taskId);
    long countByTaskIdAndCompletedTrue(UUID taskId);
}
