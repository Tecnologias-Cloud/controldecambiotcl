-- Recreate profiles_secure view with security_invoker = true
-- This ensures the view respects RLS policies from the underlying profiles table

DROP VIEW IF EXISTS public.profiles_secure;

CREATE VIEW public.profiles_secure 
WITH (security_invoker = true)
AS
SELECT 
  p.id,
  p.full_name,
  -- Mask email: show first 2 chars + *** + domain
  CASE 
    WHEN position('@' in p.email) > 2 
    THEN substring(p.email from 1 for 2) || '***@' || split_part(p.email, '@', 2)
    ELSE '***@' || split_part(p.email, '@', 2)
  END as email,
  p.is_active,
  p.can_be_approver,
  p.created_at,
  p.updated_at
FROM public.profiles p;