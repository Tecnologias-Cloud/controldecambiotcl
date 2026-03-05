ALTER TABLE public.change_requests
ADD COLUMN IF NOT EXISTS last_polled_at TIMESTAMPTZ;