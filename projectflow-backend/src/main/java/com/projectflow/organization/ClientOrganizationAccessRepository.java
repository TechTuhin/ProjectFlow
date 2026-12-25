package com.projectflow.organization;

import com.projectflow.common.Enums.ClientAccessStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClientOrganizationAccessRepository extends JpaRepository<ClientOrganizationAccess, UUID> {
    Optional<ClientOrganizationAccess> findByOrganizationIdAndClientUserId(UUID organizationId, UUID clientUserId);
    List<ClientOrganizationAccess> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);
    List<ClientOrganizationAccess> findByClientUserIdOrderByCreatedAtDesc(UUID clientUserId);
    boolean existsByOrganizationIdAndClientUserIdAndStatus(UUID organizationId, UUID clientUserId, ClientAccessStatus status);
    long countByOrganizationIdAndStatus(UUID organizationId, ClientAccessStatus status);
}
