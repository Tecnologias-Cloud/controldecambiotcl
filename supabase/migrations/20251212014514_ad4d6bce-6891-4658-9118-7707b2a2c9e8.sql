-- Add namespaces field to change_requests table
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS namespaces TEXT;