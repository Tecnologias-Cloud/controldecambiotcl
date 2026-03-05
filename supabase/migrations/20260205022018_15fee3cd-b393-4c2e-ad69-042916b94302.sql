-- Drop existing restrictive SELECT policies
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;

-- Create a single PERMISSIVE policy for SELECT that properly combines the conditions
-- Users can view their own profile OR admins can view all profiles
CREATE POLICY "View own profile or admin access"
ON public.profiles
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  auth.uid() = id 
  OR is_admin(auth.uid())
);

-- Explicitly deny anonymous access to profiles
CREATE POLICY "Deny anonymous access to profiles"
ON public.profiles
AS RESTRICTIVE
FOR SELECT
TO anon
USING (false);