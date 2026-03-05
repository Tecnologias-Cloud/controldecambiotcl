-- Add Jenkins polling tracking columns to change_requests
ALTER TABLE public.change_requests
ADD COLUMN IF NOT EXISTS jenkins_status TEXT DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS jenkins_updated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS jenkins_job TEXT,
ADD COLUMN IF NOT EXISTS jenkins_build INTEGER,
ADD COLUMN IF NOT EXISTS jenkins_url TEXT,
ADD COLUMN IF NOT EXISTS jenkins_message TEXT,
ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

-- Create index for efficient polling queries
CREATE INDEX IF NOT EXISTS idx_change_requests_jenkins_polling 
ON public.change_requests (status, jenkins_status, scheduled_at, created_at)
WHERE status = 'aprobada';