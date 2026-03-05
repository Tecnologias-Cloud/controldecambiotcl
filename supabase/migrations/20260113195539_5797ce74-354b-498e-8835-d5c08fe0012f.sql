-- Remove policies that expose emails on the base table
-- Gestores and users viewing approvers should use the secure view instead
DROP POLICY IF EXISTS "Gestores can view profiles via secure view" ON public.profiles;
DROP POLICY IF EXISTS "Users can view approver profiles for own requests" ON public.profiles;

-- Now the profiles table only has:
-- 1. Users can view own profile (auth.uid() = id) - safe, user sees their own email
-- 2. Admins can view all profiles - safe, admins need full access
-- All other access must go through profiles_secure view which masks emails