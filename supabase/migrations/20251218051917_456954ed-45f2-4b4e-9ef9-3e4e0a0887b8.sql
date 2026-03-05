-- Add clickup_task_id column to track the ClickUp task ID when created via API
ALTER TABLE public.change_requests
ADD COLUMN IF NOT EXISTS clickup_task_id TEXT;