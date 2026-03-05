-- Create a function to get approvers with masked external emails for non-admins
CREATE OR REPLACE FUNCTION public.get_change_request_approvers(_change_request_id uuid)
RETURNS TABLE (
  id uuid,
  change_request_id uuid,
  user_id uuid,
  external_email text,
  status approval_status,
  comment text,
  responded_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cra.id,
    cra.change_request_id,
    cra.user_id,
    CASE 
      WHEN public.is_admin(auth.uid()) THEN cra.external_email
      WHEN cra.external_email IS NULL THEN NULL
      ELSE 
        -- Mask email: show first 2 chars + *** + domain
        CASE 
          WHEN position('@' in cra.external_email) > 2 
          THEN substring(cra.external_email from 1 for 2) || '***@' || split_part(cra.external_email, '@', 2)
          ELSE '***@' || split_part(cra.external_email, '@', 2)
        END
    END as external_email,
    cra.status,
    cra.comment,
    cra.responded_at,
    cra.created_at
  FROM public.change_request_approvers cra
  WHERE cra.change_request_id = _change_request_id
    AND (
      public.is_admin(auth.uid()) 
      OR public.has_role(auth.uid(), 'gestor'::app_role)
      OR public.is_change_request_requester(_change_request_id, auth.uid())
      OR cra.user_id = auth.uid()
    );
END;
$$;