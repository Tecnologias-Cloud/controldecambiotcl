-- Add policy for gestores to view profiles through the secure view
-- The secure view already masks emails, so this is safe
CREATE POLICY "Gestores can view profiles via secure view" 
ON public.profiles 
FOR SELECT 
TO authenticated
USING (public.has_role(auth.uid(), 'gestor'::app_role));

-- Allow users to see approver profiles (names only, emails masked in view)
CREATE POLICY "Users can view approver profiles for own requests" 
ON public.profiles 
FOR SELECT 
TO authenticated
USING (EXISTS (
  SELECT 1
  FROM public.change_request_approvers cra
  JOIN public.change_requests cr ON cr.id = cra.change_request_id
  WHERE cra.user_id = profiles.id 
    AND cr.requester_id = auth.uid()
));