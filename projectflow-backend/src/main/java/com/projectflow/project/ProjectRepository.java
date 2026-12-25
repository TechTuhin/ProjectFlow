package com.projectflow.project;

import com.projectflow.common.Enums.ProjectStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<Project, UUID> {
    Page<Project> findByOrganizationIdAndArchived(UUID organizationId, boolean archived, Pageable pageable);
    Page<Project> findByOrganizationIdAndStatusAndArchived(UUID organizationId, ProjectStatus status, boolean archived, Pageable pageable);
    Page<Project> findByOrganizationIdAndArchivedAndNameContainingIgnoreCase(UUID organizationId, boolean archived, String search, Pageable pageable);
    List<Project> findByOrganizationId(UUID organizationId);
    boolean existsByOrganizationIdAndCodeIgnoreCase(UUID organizationId, String code);
    long countByOrganizationId(UUID organizationId);
    long countByOrganizationIdAndArchivedFalse(UUID organizationId);
    long countByOrganizationIdAndStatus(UUID organizationId, ProjectStatus status);
    long countByOrganizationIdAndArchivedFalseAndDeadlineBeforeAndStatusNotIn(
            UUID organizationId, java.time.LocalDate today, List<ProjectStatus> excludedStatuses);
    List<Project> findTop8ByOrganizationIdAndArchivedFalseAndDeadlineIsNotNullOrderByDeadlineAsc(UUID organizationId);
    long countByStatus(ProjectStatus status);
}
