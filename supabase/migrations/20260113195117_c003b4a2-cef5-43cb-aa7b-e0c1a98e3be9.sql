-- Create a secure view that masks email addresses for non-admin users
CREATE OR REPLACE VIEW public.profiles_secure
WITH (security_invoker=on) AS
SELECT 
  id,
  full_name,
  CASE 
    WHEN public.is_admin(auth.uid()) THEN email
    WHEN id = auth.uid() THEN email -- Users can see their own email
    ELSE 
      -- Mask email: show first 2 chars + *** + @domain
      CASE 
        WHEN email IS NULL THEN NULL
        WHEN position('@' in email) > 2 
        THEN substring(email from 1 for 2) || '***@' || split_part(email, '@', 2)
        ELSE '***@' || split_part(email, '@', 2)
      END
  END as email,
  is_active,
  can_be_approver,
  created_at,
  updated_at
FROM public.profiles;

-- Drop policies that expose data too broadly
DROP POLICY IF EXISTS "Gestores can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view approver profiles for own requests" ON public.profiles;
DROP POLICY IF EXISTS "Approvers can view requester profiles" ON public.profiles;

-- Keep only essential policies on base table
-- Users can only see their own profile directly
-- Admins can see all profiles directly (they need full email access)
-- For other use cases, use the secure view

-- Grant SELECT on the secure view to authenticated users
GRANT SELECT ON public.profiles_secure TO authenticated;