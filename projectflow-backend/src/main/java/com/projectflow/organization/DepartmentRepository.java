package com.projectflow.organization;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface DepartmentRepository extends JpaRepository<Department, UUID> {
    List<Department> findByOrganizationIdAndArchivedOrderByNameAsc(UUID organizationId, boolean archived);
    List<Department> findByOrganizationIdOrderByNameAsc(UUID organizationId);
    boolean existsByOrganizationIdAndNameIgnoreCase(UUID organizationId, String name);
    boolean existsByOrganizationIdAndNameIgnoreCaseAndIdNot(UUID organizationId, String name, UUID id);
    long countByOrganizationIdAndArchivedFalse(UUID organizationId);
}
