package com.projectflow.organization;

import com.projectflow.common.Enums.OrgRole;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
@RequiredArgsConstructor
public class OrgPermissionService {

    public static final String ORG_VIEW = "organization.view";
    public static final String ORG_UPDATE = "organization.update";
    public static final String ORG_SETTINGS_MANAGE = "organization.settings.manage";
    public static final String PROJECT_VIEW = "project.view";
    public static final String PROJECT_CREATE = "project.create";
    public static final String PROJECT_UPDATE = "project.update";
    public static final String PROJECT_ARCHIVE = "project.archive";
    public static final String EMPLOYEE_VIEW = "employee.view";
    public static final String EMPLOYEE_INVITE = "employee.invite";
    public static final String EMPLOYEE_UPDATE = "employee.update";
    public static final String EMPLOYEE_SUSPEND = "employee.suspend";
    public static final String JOIN_REQUEST_REVIEW = "join_request.review";
    public static final String DEPARTMENT_VIEW = "department.view";
    public static final String DEPARTMENT_MANAGE = "department.manage";
    public static final String TEAM_VIEW = "team.view";
    public static final String TEAM_MANAGE = "team.manage";
    public static final String CLIENT_VIEW = "client.view";
    public static final String CLIENT_INVITE = "client.invite";
    public static final String CLIENT_MANAGE = "client.manage";
    public static final String REPORT_VIEW = "report.organization.view";
    public static final String REPORT_EXPORT = "report.organization.export";
    public static final String ANNOUNCEMENT_VIEW = "announcement.view";
    public static final String ANNOUNCEMENT_MANAGE = "announcement.manage";
    public static final String ACTIVITY_VIEW = "activity.view";
    public static final String AUDIT_VIEW = "audit.view";
    public static final String ROLE_VIEW = "role.view";
    public static final String ROLE_MANAGE = "role.manage";

    private static final Set<String> ADMIN_PERMISSIONS = Collections.unmodifiableSet(new LinkedHashSet<>(List.of(
            ORG_VIEW, ORG_UPDATE, ORG_SETTINGS_MANAGE,
            PROJECT_VIEW, PROJECT_CREATE, PROJECT_UPDATE, PROJECT_ARCHIVE,
            EMPLOYEE_VIEW, EMPLOYEE_INVITE, EMPLOYEE_UPDATE, EMPLOYEE_SUSPEND, JOIN_REQUEST_REVIEW,
            DEPARTMENT_VIEW, DEPARTMENT_MANAGE,
            TEAM_VIEW, TEAM_MANAGE,
            CLIENT_VIEW, CLIENT_INVITE, CLIENT_MANAGE,
            REPORT_VIEW, REPORT_EXPORT,
            ANNOUNCEMENT_VIEW, ANNOUNCEMENT_MANAGE,
            ACTIVITY_VIEW, AUDIT_VIEW,
            ROLE_VIEW, ROLE_MANAGE
    )));

    private static final Set<String> CEO_PERMISSIONS = Collections.unmodifiableSet(new LinkedHashSet<>(List.of(
            ORG_VIEW,
            PROJECT_VIEW,
            EMPLOYEE_VIEW, JOIN_REQUEST_REVIEW,
            DEPARTMENT_VIEW,
            TEAM_VIEW,
            CLIENT_VIEW,
            REPORT_VIEW, REPORT_EXPORT,
            ANNOUNCEMENT_VIEW,
            ACTIVITY_VIEW, AUDIT_VIEW,
            ROLE_VIEW
    )));

    private static final Set<String> PM_PERMISSIONS = Collections.unmodifiableSet(new LinkedHashSet<>(List.of(
            ORG_VIEW,
            PROJECT_VIEW, PROJECT_CREATE, PROJECT_UPDATE,
            EMPLOYEE_VIEW,
            DEPARTMENT_VIEW,
            TEAM_VIEW, TEAM_MANAGE,
            CLIENT_VIEW,
            ANNOUNCEMENT_VIEW,
            ACTIVITY_VIEW
    )));

    private static final Set<String> MARKETING_PERMISSIONS = Collections.unmodifiableSet(new LinkedHashSet<>(List.of(
            ORG_VIEW,
            PROJECT_VIEW,
            DEPARTMENT_VIEW,
            TEAM_VIEW,
            CLIENT_VIEW, CLIENT_INVITE, CLIENT_MANAGE,
            ANNOUNCEMENT_VIEW,
            ACTIVITY_VIEW
    )));

    private static final Set<String> MEMBER_PERMISSIONS = Collections.unmodifiableSet(new LinkedHashSet<>(List.of(
            ORG_VIEW,
            PROJECT_VIEW,
            DEPARTMENT_VIEW,
            TEAM_VIEW,
            ANNOUNCEMENT_VIEW
    )));

    private final OrganizationAccessService accessService;

    public Set<String> resolvePermissions(OrgRole role) {
        if (role == null) return Set.of();
        return switch (role) {
            case ORGANIZATION_ADMIN -> ADMIN_PERMISSIONS;
            case CEO -> CEO_PERMISSIONS;
            case PROJECT_MANAGER -> PM_PERMISSIONS;
            case MARKETING_MANAGER -> MARKETING_PERMISSIONS;
            case EMPLOYEE, TEAM_MEMBER -> MEMBER_PERMISSIONS;
        };
    }

    public EffectivePermissions getMyPermissions(UUID orgId) {
        OrgRole role = accessService.requireMembership(orgId);
        return new EffectivePermissions(orgId, role, SecurityUtils.isSuperAdmin(), new ArrayList<>(resolvePermissions(role)));
    }

    public void requirePermission(UUID orgId, String permission) {
        OrgRole role = accessService.requireMembership(orgId);
        if (!resolvePermissions(role).contains(permission)) {
            throw ApiException.forbidden("Missing required permission: " + permission);
        }
    }

    public record EffectivePermissions(UUID organizationId, OrgRole role, boolean superAdmin, List<String> permissions) {}
}
