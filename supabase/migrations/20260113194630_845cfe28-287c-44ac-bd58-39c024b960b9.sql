-- Drop existing policies on projects table
DROP POLICY IF EXISTS "Everyone can view active projects" ON public.projects;
DROP POLICY IF EXISTS "Admins can manage projects" ON public.projects;

-- Create new policies requiring authentication
-- Only authenticated users can view active projects
CREATE POLICY "Authenticated users can view active projects" 
ON public.projects 
FOR SELECT 
TO authenticated
USING (is_active = true OR public.is_admin(auth.uid()));

-- Admins can manage all projects (INSERT, UPDATE, DELETE)
CREATE POLICY "Admins can manage projects" 
ON public.projects 
FOR ALL 
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Explicitly deny anonymous access by ensuring no policies apply to anon role
-- RLS is enabled and no anon policies exist = anon users blocked