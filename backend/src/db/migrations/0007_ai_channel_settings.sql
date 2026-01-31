-- AI channel settings per channel (model config)

CREATE TABLE IF NOT EXISTS ai_channel_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_type TEXT NOT NULL,
  channel_id TEXT,
  label TEXT,
  primary_model TEXT NOT NULL,
  fallback_model TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_channel_settings_type_id
  ON ai_channel_settings(channel_type, channel_id);
