-- Add discord_channel_id to bug_reports so we can edit the original Discord message
-- when reports are approved/rejected from the web platform
ALTER TABLE bug_reports ADD COLUMN IF NOT EXISTS discord_channel_id TEXT;
