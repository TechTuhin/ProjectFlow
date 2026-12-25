-- ProjectFlow V9 Migration: Internal Client / Marketing Manager role + Exactly 1 CEO per organization
-- Updates employee_join_requests allowed roles to include MARKETING_MANAGER and enforces
-- a partial unique index guaranteeing at most one CEO per organization.

ALTER TABLE employee_join_requests DROP CONSTRAINT IF EXISTS chk_ejr_requested_role;
ALTER TABLE employee_join_requests
    ADD CONSTRAINT chk_ejr_requested_role
    CHECK (requested_role IN ('EMPLOYEE', 'PROJECT_MANAGER', 'MARKETING_MANAGER', 'TEAM_MEMBER'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_ceo_per_org
    ON organization_members (organization_id)
    WHERE role = 'CEO';
