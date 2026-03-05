-- Create a secure view that masks emails for non-admin users
CREATE OR REPLACE VIEW public.profiles_secure AS
SELECT 
  id,
  full_name,
  CASE 
    WHEN auth.uid() = id OR public.is_admin(auth.uid()) THEN email
    ELSE NULL
  END as email,
  is_active,
  can_be_approver,
  created_at,
  updated_at
FROM public.profiles;

-- Grant access to the view
GRANT SELECT ON public.profiles_secure TO authenticated;

-- Add comment explaining the view
COMMENT ON VIEW public.profiles_secure IS 'Secure view of profiles that hides email addresses from non-admin users';