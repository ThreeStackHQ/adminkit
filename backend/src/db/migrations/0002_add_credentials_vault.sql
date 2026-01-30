-- Migration: Add Credentials Vault tables
-- org_credentials: org-wide API keys and secrets
-- project_variables: per-project environment variables

-- Enum for credential categories
DO $$ BEGIN
  CREATE TYPE credential_category AS ENUM ('api_key', 'token', 'secret', 'certificate', 'other');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Org-level credentials vault
CREATE TABLE IF NOT EXISTS org_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  key VARCHAR(100) NOT NULL UNIQUE,
  encrypted_value TEXT NOT NULL,
  description TEXT,
  category credential_category NOT NULL DEFAULT 'api_key',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Project-level variables
CREATE TABLE IF NOT EXISTS project_variables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key VARCHAR(255) NOT NULL,
  encrypted_value TEXT NOT NULL,
  description TEXT,
  is_secret BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_project_variables_project_id ON project_variables(project_id);
CREATE INDEX IF NOT EXISTS idx_org_credentials_category ON org_credentials(category);

-- Unique constraint: one key per project
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_variables_project_key ON project_variables(project_id, key);
