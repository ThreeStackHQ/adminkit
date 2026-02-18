-- Virtual Office: team member presence tracking
CREATE TABLE IF NOT EXISTS office_presence (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,          -- ruud, roland, marijn, bas
  platform TEXT NOT NULL,         -- discord, telegram, github, opshub
  last_activity TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_action TEXT,               -- e.g. "Sent message in #general"
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_office_presence_user ON office_presence(user_id);
CREATE INDEX IF NOT EXISTS idx_office_presence_activity ON office_presence(last_activity);
