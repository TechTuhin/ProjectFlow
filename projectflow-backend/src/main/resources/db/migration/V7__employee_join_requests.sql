-- ProjectFlow V7 Migration: Employee Join-Organization Requests
-- Allows registered employees to browse active organizations and request to join
-- as a non-privileged role (EMPLOYEE, PROJECT_MANAGER, TEAM_MEMBER).

CREATE TABLE IF NOT EXISTS employee_join_requests (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_role VARCHAR(30) NOT NULL,
    message TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ejr_requested_role CHECK (requested_role IN ('EMPLOYEE', 'PROJECT_MANAGER', 'TEAM_MEMBER')),
    CONSTRAINT chk_ejr_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_ejr_org_status ON employee_join_requests(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ejr_user ON employee_join_requests(user_id, created_at DESC);
