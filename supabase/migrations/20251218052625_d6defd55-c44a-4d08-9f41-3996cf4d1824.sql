-- Drop existing SELECT policy
DROP POLICY IF EXISTS "Users can view own profile or admins/gestors all" ON public.profiles;

-- Create separate policies for different access levels

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
ON public.profiles
FOR SELECT
USING (auth.uid() = id);

-- Admins can view all profiles
CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
USING (public.is_admin(auth.uid()));

-- Gestors can only view profiles of users involved in change requests
-- (requesters and approvers they need to work with)
CREATE POLICY "Gestors can view relevant profiles"
ON public.profiles
FOR SELECT
USING (
  public.has_role(auth.uid(), 'gestor'::app_role)
  AND (
    -- Profile is a requester of some change request
    EXISTS (
      SELECT 1 FROM public.change_requests cr
      WHERE cr.requester_id = profiles.id
    )
    OR
    -- Profile is an internal approver
    EXISTS (
      SELECT 1 FROM public.change_request_approvers cra
      WHERE cra.user_id = profiles.id
    )
  )
);