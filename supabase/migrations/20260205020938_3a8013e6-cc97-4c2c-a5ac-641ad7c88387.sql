-- Drop the overly permissive SELECT policy
DROP POLICY IF EXISTS "View project members" ON public.project_members;

-- Create a more restrictive policy
-- Users can only see their own memberships, admins and gestores can see all
CREATE POLICY "View project members"
ON public.project_members
FOR SELECT
USING (
  is_admin(auth.uid()) 
  OR has_role(auth.uid(), 'gestor'::app_role)
  OR (user_id = auth.uid())
);