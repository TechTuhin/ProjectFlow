package com.projectflow.projectmanager;

import com.projectflow.common.Enums.MilestoneStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MilestoneRepository extends JpaRepository<Milestone, UUID> {
    List<Milestone> findByProjectIdOrderByDueDateAscCreatedAtAsc(UUID projectId);
    List<Milestone> findByProjectIdInOrderByDueDateAsc(List<UUID> projectIds);
    long countByProjectIdAndMandatoryTrueAndStatusNot(UUID projectId, MilestoneStatus status);
    long countByProjectId(UUID projectId);
    long countByProjectIdAndStatus(UUID projectId, MilestoneStatus status);
}
