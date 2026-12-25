package com.projectflow.projectmanager;

import com.projectflow.common.Enums.ProjectRequestStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectRequestRepository extends JpaRepository<ProjectRequest, UUID> {
    List<ProjectRequest> findBySenderOrganizationIdOrderByCreatedAtDesc(UUID senderOrganizationId);
    List<ProjectRequest> findByRecipientOrganizationIdOrderByCreatedAtDesc(UUID recipientOrganizationId);
    List<ProjectRequest> findByRecipientClientUserIdOrderByCreatedAtDesc(UUID clientUserId);
    List<ProjectRequest> findBySenderUserIdOrderByCreatedAtDesc(UUID senderUserId);
    long countByRecipientOrganizationIdAndStatusIn(UUID recipientOrganizationId, List<ProjectRequestStatus> statuses);
    long countBySenderOrganizationIdAndStatusIn(UUID senderOrganizationId, List<ProjectRequestStatus> statuses);
}
