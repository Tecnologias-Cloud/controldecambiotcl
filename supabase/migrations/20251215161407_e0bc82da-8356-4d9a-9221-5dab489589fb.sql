-- Fix the RLS policy bug: change_request_approvers.change_request_id was compared to itself
-- instead of to change_requests.id

DROP POLICY IF EXISTS "View own or assigned change requests" ON public.change_requests;

CREATE POLICY "View own or assigned change requests" ON public.change_requests
FOR SELECT TO authenticated 
USING (
  requester_id = auth.uid() 
  OR public.is_admin(auth.uid())
  OR public.has_role(auth.uid(), 'gestor'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.change_request_approvers 
    WHERE change_request_approvers.change_request_id = change_requests.id 
    AND change_request_approvers.user_id = auth.uid()
  )
);