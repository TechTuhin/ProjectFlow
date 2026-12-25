-- ProjectFlow V2 Migration: Three Registration Systems (Organization, User, Client)
-- Adds CEO/EMPLOYEE/CLIENT roles, organization verification metadata,
-- single-use hashed invitations, client org access approval, and dedicated token tables.

-- 1. Expand users table with profile & OAuth metadata + updated roles
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
ALTER TABLE users ADD CONSTRAINT chk_users_role
    CHECK (role IN ('SUPER_ADMIN', 'ORGANIZATION_ADMIN', 'CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'TEAM_MEMBER', 'CLIENT'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40);
ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(120);
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name VARCHAR(160);
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_user_id VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_provider_id
    ON users(auth_provider, provider_user_id)
    WHERE provider_user_id IS NOT NULL;

-- 2. Expand organizations with business details & verification status
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS organization_type VARCHAR(80);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS official_email VARCHAR(255);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS phone_number VARCHAR(40);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS country VARCHAR(100);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS state VARCHAR(100);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS business_address TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS website VARCHAR(512);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS verification_status VARCHAR(35) NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE organizations DROP CONSTRAINT IF EXISTS chk_organizations_verification_status;
ALTER TABLE organizations ADD CONSTRAINT chk_organizations_verification_status
    CHECK (verification_status IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_organizations_official_email
    ON organizations(LOWER(official_email))
    WHERE official_email IS NOT NULL;

-- 3. Expand organization_members role constraint
ALTER TABLE organization_members DROP CONSTRAINT IF EXISTS chk_org_members_role;
ALTER TABLE organization_members ADD CONSTRAINT chk_org_members_role
    CHECK (role IN ('ORGANIZATION_ADMIN', 'CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'TEAM_MEMBER'));

-- 4. Expand project_members role constraint to allow explicit CLIENT project sharing
ALTER TABLE project_members DROP CONSTRAINT IF EXISTS chk_project_members_role;
ALTER TABLE project_members ADD CONSTRAINT chk_project_members_role
    CHECK (role IN ('PROJECT_MANAGER', 'TEAM_MEMBER', 'EMPLOYEE', 'CLIENT'));

-- 5. organization_invitations (single-use, expiring, SHA-256 hashed)
CREATE TABLE IF NOT EXISTS organization_invitations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email VARCHAR(255),
    invited_role VARCHAR(40) NOT NULL,
    invitation_type VARCHAR(20) NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    department VARCHAR(120),
    job_designation VARCHAR(120),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    accepted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    accepted_at TIMESTAMPTZ,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_org_invitations_token_hash UNIQUE (token_hash),
    CONSTRAINT chk_org_invitations_type CHECK (invitation_type IN ('USER', 'CLIENT')),
    CONSTRAINT chk_org_invitations_role CHECK (invited_role IN ('ORGANIZATION_ADMIN', 'CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'TEAM_MEMBER', 'CLIENT'))
);

CREATE INDEX IF NOT EXISTS idx_org_invitations_org ON organization_invitations(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_invitations_email ON organization_invitations(LOWER(email));

-- 6. client_organization_access (explicit approval workflow for external clients)
CREATE TABLE IF NOT EXISTS client_organization_access (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    client_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(25) NOT NULL DEFAULT 'PENDING',
    invitation_id UUID REFERENCES organization_invitations(id) ON DELETE SET NULL,
    request_note TEXT,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_client_org_access_pair UNIQUE (organization_id, client_user_id),
    CONSTRAINT chk_client_org_access_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED'))
);

CREATE INDEX IF NOT EXISTS idx_client_org_access_org_status ON client_organization_access(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_client_org_access_client ON client_organization_access(client_user_id);

-- 7. email_verification_tokens (single-use hashed tokens)
CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_email_verification_token_hash UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_email_verification_user ON email_verification_tokens(user_id);

-- 8. password_reset_tokens (single-use hashed tokens)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_password_reset_token_hash UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
