-- Drop the policy that exposes email addresses to gestors
DROP POLICY IF EXISTS "Gestors can view profiles for own requests" ON public.profiles;

-- Create a security definer function that returns only safe profile data (no email)
-- This allows gestors to see approver names without exposing email addresses
CREATE OR REPLACE FUNCTION public.get_approver_profiles_for_request(_change_request_id uuid)
RETURNS TABLE(id uuid, full_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only return if user is the requester of this change request, or is admin/gestor
  IF NOT (
    public.is_admin(auth.uid()) 
    OR public.has_role(auth.uid(), 'gestor'::app_role)
    OR public.is_change_request_requester(_change_request_id, auth.uid())
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 
    p.id,
    p.full_name
  FROM public.profiles p
  JOIN public.change_request_approvers cra ON cra.user_id = p.id
  WHERE cra.change_request_id = _change_request_id;
END;
$$;