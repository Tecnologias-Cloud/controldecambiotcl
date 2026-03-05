-- Drop the existing overly broad SELECT policy
DROP POLICY IF EXISTS "Users can view profiles" ON public.profiles;

-- Policy 1: Users can view their own profile
CREATE POLICY "Users can view own profile"
ON public.profiles
FOR SELECT
USING (auth.uid() = id);

-- Policy 2: Admins can view all profiles
CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
USING (is_admin(auth.uid()));

-- Policy 3: Gestores can view all profiles (needed for managing requests)
CREATE POLICY "Gestores can view all profiles"
ON public.profiles
FOR SELECT
USING (has_role(auth.uid(), 'gestor'::app_role));

-- Policy 4: Users can view profiles of approvers assigned to their change requests
CREATE POLICY "Users can view approver profiles for own requests"
ON public.profiles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM change_request_approvers cra
    JOIN change_requests cr ON cr.id = cra.change_request_id
    WHERE cra.user_id = profiles.id 
    AND cr.requester_id = auth.uid()
  )
);

-- Policy 5: Approvers can view profile of request owner for requests they're assigned to
CREATE POLICY "Approvers can view requester profiles"
ON public.profiles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM change_requests cr
    JOIN change_request_approvers cra ON cra.change_request_id = cr.id
    WHERE cr.requester_id = profiles.id 
    AND cra.user_id = auth.uid()
  )
);