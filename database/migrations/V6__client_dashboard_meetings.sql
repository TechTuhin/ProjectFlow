-- ProjectFlow V6 Migration: Client Dashboard
-- Adds project_meetings and optional client request details (category, expected_deliverables, expected_start_date).

ALTER TABLE project_requests ADD COLUMN IF NOT EXISTS category VARCHAR(100);
ALTER TABLE project_requests ADD COLUMN IF NOT EXISTS expected_deliverables TEXT;
ALTER TABLE project_requests ADD COLUMN IF NOT EXISTS expected_start_date DATE;

CREATE TABLE IF NOT EXISTS project_meetings (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    client_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    meeting_url VARCHAR(512),
    scheduled_at TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_meetings_status CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_project_meetings_client ON project_meetings(client_user_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_project_meetings_project ON project_meetings(project_id, scheduled_at);
