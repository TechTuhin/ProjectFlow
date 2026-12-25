package com.projectflow.organization;

import com.projectflow.common.Enums.OrgRole;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OrganizationAccessService {

    private final OrganizationMemberRepository memberRepository;
    private final OrganizationRepository organizationRepository;

    public Organization requireActiveOrganization(UUID orgId) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
        if (!org.isActive() && !SecurityUtils.isSuperAdmin()) {
            throw ApiException.forbidden("Organization is inactive");
        }
        return org;
    }

    public OrgRole requireMembership(UUID orgId) {
        if (SecurityUtils.isSuperAdmin()) {
            requireActiveOrganization(orgId);
            return OrgRole.ORGANIZATION_ADMIN;
        }
        UUID userId = SecurityUtils.currentUserId();
        return memberRepository.findByOrganizationIdAndUserId(orgId, userId)
                .map(OrganizationMember::getRole)
                .orElseThrow(() -> ApiException.forbidden("You do not belong to this organization"));
    }

    public void requireOrgAdmin(UUID orgId) {
        OrgRole role = requireMembership(orgId);
        if (role != OrgRole.ORGANIZATION_ADMIN) {
            throw ApiException.forbidden("Organization admin permissions required");
        }
    }

    public OrgRole requireOrgAdminOrCeo(UUID orgId) {
        OrgRole role = requireMembership(orgId);
        if (role != OrgRole.ORGANIZATION_ADMIN && role != OrgRole.CEO) {
            throw ApiException.forbidden("Organization admin or CEO permissions required");
        }
        return role;
    }

    public void requireManagerOrAdmin(UUID orgId) {
        OrgRole role = requireMembership(orgId);
        if (role != OrgRole.ORGANIZATION_ADMIN && role != OrgRole.CEO && role != OrgRole.PROJECT_MANAGER) {
            throw ApiException.forbidden("Project manager, CEO, or organization admin permissions required");
        }
    }

    public boolean isMember(UUID orgId, UUID userId) {
        return memberRepository.existsByOrganizationIdAndUserId(orgId, userId);
    }
}
