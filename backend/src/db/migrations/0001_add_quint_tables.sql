-- Migration: Add Quint API tables
-- Description: Tables for Quint/QuintCoder API key authentication and team status tracking

-- ============================================
-- Table: quint_api_keys
-- ============================================
CREATE TABLE IF NOT EXISTS quint_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  key_hash VARCHAR(255) NOT NULL,
  key_prefix VARCHAR(10) NOT NULL,
  last_used_at TIMESTAMP,
  expires_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quint_api_keys_user_id ON quint_api_keys(user_id);
CREATE INDEX idx_quint_api_keys_key_prefix ON quint_api_keys(key_prefix);

-- ============================================
-- Table: quint_team_status
-- ============================================
CREATE TABLE IF NOT EXISTS quint_team_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'offline',
  current_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  current_project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  status_message VARCHAR(500),
  last_heartbeat TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quint_team_status_user_id ON quint_team_status(user_id);
