-- Migration: Add time_entries table
-- Description: Time tracking for tasks — manual entries, timers, and automated logging from Quint/QuintCoder

-- Create the source enum
DO $$ BEGIN
  CREATE TYPE time_entry_source AS ENUM ('manual', 'timer', 'quint', 'quintcoder');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create the time_entries table
CREATE TABLE IF NOT EXISTS time_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  started_at TIMESTAMP NOT NULL,
  ended_at TIMESTAMP,
  duration INTEGER NOT NULL, -- in minutes
  description TEXT,
  source time_entry_source NOT NULL DEFAULT 'manual',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_time_entries_task_id ON time_entries(task_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_user_id ON time_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_started_at ON time_entries(started_at);
