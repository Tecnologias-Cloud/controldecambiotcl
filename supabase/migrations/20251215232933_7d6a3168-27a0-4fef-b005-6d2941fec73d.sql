-- Add notification tracking columns to change_requests table
-- These columns track the status of email, Teams, and ClickUp notifications

-- Email notifications tracking
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS email_notifications_sent BOOLEAN DEFAULT false;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS email_notifications_at TIMESTAMPTZ;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS email_notifications_error TEXT;

-- Teams notifications tracking
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS teams_notification_sent BOOLEAN DEFAULT false;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS teams_notification_at TIMESTAMPTZ;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS teams_notification_error TEXT;

-- ClickUp notifications tracking
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS clickup_notification_sent BOOLEAN DEFAULT false;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS clickup_notification_at TIMESTAMPTZ;

ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS clickup_notification_error TEXT;