package com.projectflow.organization;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrganizationInvitationRepository extends JpaRepository<OrganizationInvitation, UUID> {
    Optional<OrganizationInvitation> findByTokenHash(String tokenHash);
    List<OrganizationInvitation> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);
    long countByOrganizationIdAndRevokedFalseAndAcceptedAtIsNullAndExpiresAtAfter(UUID organizationId, java.time.Instant now);
}
