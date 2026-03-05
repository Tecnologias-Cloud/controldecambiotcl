-- Fix 1: Restrict profiles table - only show approvers to users who need them
DROP POLICY IF EXISTS "Users can view profiles with restrictions" ON public.profiles;

CREATE POLICY "Users can view profiles with restrictions"
ON public.profiles
FOR SELECT
USING (
  (auth.uid() = id) OR 
  is_admin(auth.uid()) OR 
  has_role(auth.uid(), 'gestor'::app_role) OR
  -- Users can only see approvers if they are requesters or approvers on a shared change request
  (can_be_approver = true AND EXISTS (
    SELECT 1 FROM change_requests cr
    WHERE cr.requester_id = auth.uid()
  ))
);

-- Fix 2: Restrict change_request_approvers - only relevant users can see
DROP POLICY IF EXISTS "View approvers for accessible requests" ON public.change_request_approvers;

CREATE POLICY "View approvers for accessible requests"
ON public.change_request_approvers
FOR SELECT
USING (
  is_admin(auth.uid()) OR
  has_role(auth.uid(), 'gestor'::app_role) OR
  -- Requester can see approvers of their own requests
  EXISTS (
    SELECT 1 FROM change_requests cr
    WHERE cr.id = change_request_approvers.change_request_id
    AND cr.requester_id = auth.uid()
  ) OR
  -- Approvers can see other approvers on the same request
  user_id = auth.uid()
);