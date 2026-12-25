package com.projectflow.projectmanager;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectReviewRepository extends JpaRepository<ProjectReview, UUID> {
    List<ProjectReview> findByProjectIdOrderByCreatedAtDesc(UUID projectId);
    List<ProjectReview> findByTaskIdOrderByCreatedAtDesc(UUID taskId);
    List<ProjectReview> findByDeliverableIdOrderByCreatedAtDesc(UUID deliverableId);
    List<ProjectReview> findTop30ByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);
}
