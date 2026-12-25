package com.projectflow.organization;

import com.projectflow.audit.AuditService;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final TeamRepository teamRepository;
    private final OrganizationAccessService accessService;
    private final OrganizationMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<DepartmentResponse> listDepartments(UUID orgId, boolean includeArchived) {
        accessService.requireMembership(orgId);
        List<Department> list = includeArchived
                ? departmentRepository.findByOrganizationIdOrderByNameAsc(orgId)
                : departmentRepository.findByOrganizationIdAndArchivedOrderByNameAsc(orgId, false);
        Map<UUID, User> leads = userRepository.findAllById(
                        list.stream().map(Department::getLeadUserId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return list.stream().map(d -> toResponse(d, leads.get(d.getLeadUserId()))).toList();
    }

    @Transactional
    public DepartmentResponse createDepartment(UUID orgId, DepartmentRequest req) {
        accessService.requireOrgAdmin(orgId);
        accessService.requireActiveOrganization(orgId);
        String name = req.getName().trim();
        if (departmentRepository.existsByOrganizationIdAndNameIgnoreCase(orgId, name)) {
            throw ApiException.conflict("A department with this name already exists in this organization");
        }
        if (req.getLeadUserId() != null && !memberRepository.existsByOrganizationIdAndUserId(orgId, req.getLeadUserId())) {
            throw ApiException.badRequest("Department lead must be an active member of this organization");
        }
        Department dept = departmentRepository.save(Department.builder()
                .organizationId(orgId)
                .name(name)
                .description(req.getDescription() != null ? req.getDescription().trim() : null)
                .leadUserId(req.getLeadUserId())
                .createdBy(SecurityUtils.currentUserId())
                .build());
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "DEPARTMENT_CREATED", "DEPARTMENT", dept.getId(), "Created department " + dept.getName(), null);
        User lead = dept.getLeadUserId() != null ? userRepository.findById(dept.getLeadUserId()).orElse(null) : null;
        return toResponse(dept, lead);
    }

    @Transactional
    public DepartmentResponse updateDepartment(UUID departmentId, DepartmentRequest req) {
        Department dept = departmentRepository.findById(departmentId)
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        accessService.requireOrgAdmin(dept.getOrganizationId());
        String name = req.getName().trim();
        if (departmentRepository.existsByOrganizationIdAndNameIgnoreCaseAndIdNot(dept.getOrganizationId(), name, departmentId)) {
            throw ApiException.conflict("Another department with this name already exists");
        }
        if (req.getLeadUserId() != null
                && !memberRepository.existsByOrganizationIdAndUserId(dept.getOrganizationId(), req.getLeadUserId())) {
            throw ApiException.badRequest("Department lead must be an active member of this organization");
        }
        dept.setName(name);
        dept.setDescription(req.getDescription() != null ? req.getDescription().trim() : null);
        dept.setLeadUserId(req.getLeadUserId());
        dept = departmentRepository.save(dept);
        auditService.log(dept.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "DEPARTMENT_UPDATED", "DEPARTMENT", dept.getId(), "Updated department " + dept.getName(), null);
        User lead = dept.getLeadUserId() != null ? userRepository.findById(dept.getLeadUserId()).orElse(null) : null;
        return toResponse(dept, lead);
    }

    @Transactional
    public DepartmentResponse setArchived(UUID departmentId, boolean archived) {
        Department dept = departmentRepository.findById(departmentId)
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        accessService.requireOrgAdmin(dept.getOrganizationId());
        dept.setArchived(archived);
        dept = departmentRepository.save(dept);
        auditService.log(dept.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                archived ? "DEPARTMENT_ARCHIVED" : "DEPARTMENT_RESTORED", "DEPARTMENT", dept.getId(),
                (archived ? "Archived" : "Restored") + " department " + dept.getName(), null);
        User lead = dept.getLeadUserId() != null ? userRepository.findById(dept.getLeadUserId()).orElse(null) : null;
        return toResponse(dept, lead);
    }

    private DepartmentResponse toResponse(Department d, User lead) {
        return DepartmentResponse.builder()
                .id(d.getId())
                .organizationId(d.getOrganizationId())
                .name(d.getName())
                .description(d.getDescription())
                .leadUserId(d.getLeadUserId())
                .leadFullName(lead != null ? lead.getFullName() : null)
                .teamCount(teamRepository.countByDepartmentId(d.getId()))
                .archived(d.isArchived())
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt())
                .build();
    }

    @Data
    public static class DepartmentRequest {
        @NotBlank(message = "Department name is required")
        @Size(max = 140)
        private String name;

        @Size(max = 1000)
        private String description;

        private UUID leadUserId;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DepartmentResponse {
        private UUID id;
        private UUID organizationId;
        private String name;
        private String description;
        private UUID leadUserId;
        private String leadFullName;
        private long teamCount;
        private boolean archived;
        private Instant createdAt;
        private Instant updatedAt;
    }
}
