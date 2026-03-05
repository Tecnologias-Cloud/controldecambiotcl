-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;

-- Create a more restrictive policy:
-- Users can see their own profile
-- Admins and gestors can see all profiles (needed for user management and approver selection)
CREATE POLICY "Users can view profiles with restrictions"
ON public.profiles
FOR SELECT
USING (
  auth.uid() = id 
  OR is_admin(auth.uid()) 
  OR has_role(auth.uid(), 'gestor')
  OR (can_be_approver = true)  -- Allow seeing potential approvers for change request form
);