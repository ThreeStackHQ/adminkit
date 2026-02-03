-- CV-T45: Add ideas table for numbered ideas

-- Create idea status enum
DO $$ BEGIN
    CREATE TYPE idea_status AS ENUM ('draft', 'discussed', 'approved', 'rejected', 'converted');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create ideas table
CREATE TABLE IF NOT EXISTS ideas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    display_id VARCHAR(20) UNIQUE,
    
    title VARCHAR(500) NOT NULL,
    description TEXT,
    status idea_status NOT NULL DEFAULT 'draft',
    
    icon TEXT,
    source VARCHAR(50),
    
    converted_to_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    converted_to_epic_id UUID REFERENCES epics(id) ON DELETE SET NULL,
    
    discord_message_id TEXT,
    discord_thread_id TEXT,
    
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS ideas_project_id_idx ON ideas(project_id);
CREATE INDEX IF NOT EXISTS ideas_author_id_idx ON ideas(author_id);
CREATE INDEX IF NOT EXISTS ideas_status_idx ON ideas(status);
