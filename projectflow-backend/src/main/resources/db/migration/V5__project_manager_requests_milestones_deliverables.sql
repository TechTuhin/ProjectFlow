-- ProjectFlow V5 Migration: Project Manager Dashboard
-- Adds project requests (Org-to-Org / Org-to-Client / Client-to-Org), milestones, deliverables,
-- review history, and extended project metadata & status lifecycles.

ALTER TABLE projects ADD COLUMN IF NOT EXISTS budget NUMERIC(14, 2);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS objectives TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS partner_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS client_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE projects DROP CONSTRAINT IF EXISTS chk_projects_status;
ALTER TABLE projects ADD CONSTRAINT chk_projects_status
    CHECK (status IN (
        'DRAFT',
        'SENT',
        'UNDER_REVIEW',
        'ACCEPTED',
        'REJECTED',
        'NEGOTIATION',
        'PLANNING',
        'IN_PROGRESS',
        'ON_HOLD',
        'SUBMITTED',
        'CLIENT_REVIEW',
        'REVISION_REQUIRED',
        'COMPLETED',
        'CANCELLED',
        'ARCHIVED'
    ));

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_status;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_status
    CHECK (status IN (
        'TODO',
        'ASSIGNED',
        'IN_PROGRESS',
        'IN_REVIEW',
        'BLOCKED',
        'SUBMITTED',
        'REVISION_REQUIRED',
        'COMPLETED',
        'CANCELLED',
        'DONE'
    ));

CREATE TABLE IF NOT EXISTS project_requests (
    id UUID PRIMARY KEY,
    request_type VARCHAR(30) NOT NULL,
    sender_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    sender_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    recipient_client_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    objectives TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    proposed_budget NUMERIC(14, 2),
    proposed_deadline DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    review_note TEXT,
    created_project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_project_requests_type CHECK (request_type IN ('ORG_TO_ORG', 'ORG_TO_CLIENT', 'CLIENT_TO_ORG')),
    CONSTRAINT chk_project_requests_status CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'ACCEPTED', 'REJECTED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_project_requests_sender_org ON project_requests(sender_organization_id, status);
CREATE INDEX IF NOT EXISTS idx_project_requests_recipient_org ON project_requests(recipient_organization_id, status);
CREATE INDEX IF NOT EXISTS idx_project_requests_recipient_client ON project_requests(recipient_client_user_id, status);

CREATE TABLE IF NOT EXISTS project_milestones (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    due_date DATE,
    responsible_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    completed_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_milestones_status CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_milestones_project ON project_milestones(project_id, status);

CREATE TABLE IF NOT EXISTS project_deliverables (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id UUID REFERENCES project_milestones(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    submission_note TEXT,
    review_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    submitted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ,
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_deliverables_status CHECK (review_status IN ('PENDING', 'IN_REVIEW', 'APPROVED', 'REVISION_REQUIRED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS idx_deliverables_project ON project_deliverables(project_id, review_status);

CREATE TABLE IF NOT EXISTS project_reviews (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    deliverable_id UUID REFERENCES project_deliverables(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    decision VARCHAR(30) NOT NULL,
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_reviews_decision CHECK (decision IN ('IN_REVIEW', 'APPROVED', 'REVISION_REQUIRED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS idx_project_reviews_project ON project_reviews(project_id, created_at DESC);
