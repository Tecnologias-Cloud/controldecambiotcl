-- Fix project_members visibility - restrict to relevant users only
DROP POLICY IF EXISTS "View project members" ON public.project_members;

CREATE POLICY "View project members"
ON public.project_members
FOR SELECT
USING (
  is_admin(auth.uid()) OR
  has_role(auth.uid(), 'gestor'::app_role) OR
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM project_members pm
    WHERE pm.project_id = project_members.project_id
    AND pm.user_id = auth.uid()
  )
);