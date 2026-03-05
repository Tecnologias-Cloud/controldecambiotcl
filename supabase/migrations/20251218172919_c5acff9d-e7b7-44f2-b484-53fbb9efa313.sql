-- Drop the overly permissive public policy
DROP POLICY IF EXISTS "Everyone can view namespaces" ON public.project_environment_namespaces;

-- Create a new policy that requires authentication
CREATE POLICY "Authenticated users can view namespaces"
ON public.project_environment_namespaces
FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);