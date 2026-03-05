-- Drop the overly permissive policy
DROP POLICY IF EXISTS "Authenticated users can view active qa_projects" ON public.qa_projects;

-- Create a restrictive policy that only allows admin/gestor roles to view
CREATE POLICY "Admins and gestores can view qa_projects"
ON public.qa_projects
FOR SELECT
USING (
  public.is_admin(auth.uid()) 
  OR public.has_role(auth.uid(), 'gestor'::app_role)
);