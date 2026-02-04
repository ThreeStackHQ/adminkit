-- CV-T59: Add PRD fields to ideas table

ALTER TABLE ideas 
ADD COLUMN IF NOT EXISTS prd TEXT,
ADD COLUMN IF NOT EXISTS prd_status VARCHAR(50);

-- Create index for prd_status for filtering
CREATE INDEX IF NOT EXISTS ideas_prd_status_idx ON ideas(prd_status);
