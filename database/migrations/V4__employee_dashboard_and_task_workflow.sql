-- ProjectFlow V4 Migration: Employee Dashboard & Task Submission Workflow
-- Adds task workflow columns (start_date, progress_percent, blocker_reason, submission_note, submitted_at, completed_at, revision_note)
-- and expands task statuses while remaining backward-compatible with TODO/IN_PROGRESS/IN_REVIEW/DONE.

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS progress_percent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS blocker_reason TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS submission_note TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS revision_note TEXT;

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS chk_tasks_progress;
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_progress
    CHECK (progress_percent >= 0 AND progress_percent <= 100);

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
        'DONE'
    ));

CREATE INDEX IF NOT EXISTS idx_tasks_assignee_status ON tasks(assignee_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_due_date ON tasks(assignee_id, due_date);
