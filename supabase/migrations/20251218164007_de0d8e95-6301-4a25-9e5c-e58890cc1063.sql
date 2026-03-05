-- Drop the overly permissive gestor policy
DROP POLICY IF EXISTS "Gestors can view relevant profiles" ON public.profiles;

-- Create a more restrictive policy: gestors can only see profiles for change requests they created
CREATE POLICY "Gestors can view profiles for own requests"
ON public.profiles
FOR SELECT
USING (
  public.has_role(auth.uid(), 'gestor'::app_role)
  AND (
    -- Only profiles that are approvers on the gestor's own change requests
    EXISTS (
      SELECT 1
      FROM public.change_requests cr
      JOIN public.change_request_approvers cra ON cra.change_request_id = cr.id
      WHERE cr.requester_id = auth.uid()
        AND cra.user_id = profiles.id
    )
  )
);