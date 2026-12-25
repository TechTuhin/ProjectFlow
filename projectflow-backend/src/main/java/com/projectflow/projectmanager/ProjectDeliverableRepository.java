package com.projectflow.projectmanager;

import com.projectflow.common.Enums.ReviewStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectDeliverableRepository extends JpaRepository<ProjectDeliverable, UUID> {
    List<ProjectDeliverable> findByProjectIdOrderByCreatedAtDesc(UUID projectId);
    List<ProjectDeliverable> findByProjectIdInOrderByCreatedAtDesc(List<UUID> projectIds);
    long countByProjectIdAndReviewStatusIn(UUID projectId, List<ReviewStatus> statuses);
}
