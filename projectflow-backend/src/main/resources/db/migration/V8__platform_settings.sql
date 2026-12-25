-- ProjectFlow V8 Migration: Platform Settings for Super Admin Console
-- Stores non-secret platform-level configuration values.

CREATE TABLE IF NOT EXISTS platform_settings (
    id UUID PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value TEXT,
    description VARCHAR(255),
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_settings (id, setting_key, setting_value, description)
VALUES
    ('00000000-0000-0000-0000-000000000801', 'maintenance_mode', 'false', 'When enabled, displays maintenance notice to non-admin users'),
    ('00000000-0000-0000-0000-000000000802', 'allow_public_registration', 'true', 'Allow public organization, employee, and client registrations'),
    ('00000000-0000-0000-0000-000000000803', 'require_email_verification', 'true', 'Require email verification before activating new workspaces'),
    ('00000000-0000-0000-0000-000000000804', 'platform_support_email', 'support@projectflow.local', 'Support contact address displayed in help & notifications')
ON CONFLICT (setting_key) DO NOTHING;
