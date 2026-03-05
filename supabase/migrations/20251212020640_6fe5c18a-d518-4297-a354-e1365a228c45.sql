-- Drop the overly permissive INSERT policy
DROP POLICY IF EXISTS "Insert audit logs" ON public.audit_logs;

-- Create a restrictive policy: users can only insert audit logs for their own actions
CREATE POLICY "Insert audit logs"
ON public.audit_logs
FOR INSERT
WITH CHECK (user_id = auth.uid());