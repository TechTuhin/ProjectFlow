package com.projectflow.task;

import com.projectflow.common.Enums.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface TaskRepository extends JpaRepository<Task, UUID> {
    List<Task> findByProjectIdOrderByStatusAscPositionAscCreatedAtAsc(UUID projectId);
    List<Task> findByProjectIdAndStatusOrderByPositionAscCreatedAtAsc(UUID projectId, TaskStatus status);
    List<Task> findByAssigneeIdAndStatusNotOrderByDueDateAsc(UUID assigneeId, TaskStatus status);
    List<Task> findByAssigneeIdOrderByDueDateAscCreatedAtDesc(UUID assigneeId);
    List<Task> findByProjectIdIn(List<UUID> projectIds);
    List<Task> findByDueDateBetweenAndStatusNot(LocalDate start, LocalDate end, TaskStatus status);
    long countByProjectId(UUID projectId);
    long countByProjectIdAndStatus(UUID projectId, TaskStatus status);
    long countByProjectIdAndStatusIn(UUID projectId, List<TaskStatus> statuses);
    long countByOrganizationId(UUID organizationId);
    long countByOrganizationIdAndStatus(UUID organizationId, TaskStatus status);
    long countByOrganizationIdAndStatusNot(UUID organizationId, TaskStatus status);
    long countByOrganizationIdAndDueDateBeforeAndStatusNot(UUID organizationId, LocalDate today, TaskStatus status);
    long countByStatusNot(TaskStatus status);
    long countByStatus(TaskStatus status);
}
