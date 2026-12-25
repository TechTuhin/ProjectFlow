package com.projectflow.ai;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AiGenerationRepository extends JpaRepository<AiGeneration, UUID> {
    Page<AiGeneration> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId, Pageable pageable);
}
