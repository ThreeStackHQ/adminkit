-- Migration: Add branches, releases, and release_items tables
-- Date: 2026-01-31

-- Enums
DO $$ BEGIN
  CREATE TYPE branch_status AS ENUM ('active', 'stale', 'merged', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE release_item_type AS ENUM ('task', 'pr', 'fix', 'other');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Branches table
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(500) NOT NULL,
  sha VARCHAR(40) NOT NULL,
  status branch_status NOT NULL DEFAULT 'active',
  author_github VARCHAR(255),
  author_user_id UUID REFERENCES users(id),
  is_default BOOLEAN NOT NULL DEFAULT false,
  ahead_by INTEGER DEFAULT 0,
  behind_by INTEGER DEFAULT 0,
  last_commit_message TEXT,
  last_commit_date TIMESTAMP,
  linked_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  pr_number INTEGER,
  pr_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Releases table
CREATE TABLE IF NOT EXISTS releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version VARCHAR(50) NOT NULL,
  title VARCHAR(500),
  changelog TEXT,
  github_release_id TEXT,
  github_release_url TEXT,
  tag_name VARCHAR(100),
  target_commitish VARCHAR(255),
  is_draft BOOLEAN NOT NULL DEFAULT false,
  is_prerelease BOOLEAN NOT NULL DEFAULT false,
  deployed_staging BOOLEAN DEFAULT false,
  deployed_staging_at TIMESTAMP,
  deployed_production BOOLEAN DEFAULT false,
  deployed_production_at TIMESTAMP,
  created_by UUID REFERENCES users(id),
  published_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Release items table
CREATE TABLE IF NOT EXISTS release_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  release_id UUID NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  type release_item_type NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  pr_number INTEGER,
  pr_url TEXT,
  commit_sha VARCHAR(40),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_branches_project_id ON branches(project_id);
CREATE INDEX IF NOT EXISTS idx_branches_status ON branches(status);
CREATE INDEX IF NOT EXISTS idx_branches_name ON branches(name);
CREATE INDEX IF NOT EXISTS idx_branches_linked_task ON branches(linked_task_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_project_name ON branches(project_id, name);

CREATE INDEX IF NOT EXISTS idx_releases_project_id ON releases(project_id);
CREATE INDEX IF NOT EXISTS idx_releases_version ON releases(version);
CREATE INDEX IF NOT EXISTS idx_releases_created_at ON releases(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_release_items_release_id ON release_items(release_id);
CREATE INDEX IF NOT EXISTS idx_release_items_task_id ON release_items(task_id);
