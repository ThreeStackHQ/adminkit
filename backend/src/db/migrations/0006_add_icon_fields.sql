-- Add icon field to projects, epics, and tasks
-- Stores a Material Symbols icon name (e.g. "dashboard", "rocket_launch", "bug_report")
-- Nullable — frontend falls back to keyword-based icon mapping when NULL

ALTER TABLE projects ADD COLUMN IF NOT EXISTS icon TEXT;
ALTER TABLE epics ADD COLUMN IF NOT EXISTS icon TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS icon TEXT;
