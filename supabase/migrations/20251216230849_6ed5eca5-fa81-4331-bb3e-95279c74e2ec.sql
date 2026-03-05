-- Drop the unprotected profiles_secure view
-- This view has no RLS and exposes sensitive user data
-- The existing SECURITY DEFINER functions (get_available_approvers, get_profiles_for_gestors) 
-- provide controlled access to profile data without exposing emails
DROP VIEW IF EXISTS public.profiles_secure;