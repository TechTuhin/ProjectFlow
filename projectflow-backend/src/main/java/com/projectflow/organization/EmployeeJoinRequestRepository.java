package com.projectflow.organization;

import com.projectflow.common.Enums.JoinRequestStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeJoinRequestRepository extends JpaRepository<EmployeeJoinRequest, UUID> {
    List<EmployeeJoinRequest> findByUserIdOrderByCreatedAtDesc(UUID userId);
    List<EmployeeJoinRequest> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);
    Optional<EmployeeJoinRequest> findFirstByOrganizationIdAndUserIdAndStatus(
            UUID organizationId, UUID userId, JoinRequestStatus status);
    boolean existsByOrganizationIdAndUserIdAndStatus(
            UUID organizationId, UUID userId, JoinRequestStatus status);
    long countByOrganizationIdAndStatus(UUID organizationId, JoinRequestStatus status);
}
