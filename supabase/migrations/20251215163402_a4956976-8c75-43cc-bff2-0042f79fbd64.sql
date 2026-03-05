-- Fix infinite recursion in RLS policies for change_requests and change_request_approvers
-- The cycle was: change_requests SELECT -> change_request_approvers -> change_requests

-- Drop existing problematic policies
DROP POLICY IF EXISTS "View own or assigned change requests" ON public.change_requests;
DROP POLICY IF EXISTS "Create own change requests" ON public.change_requests;
DROP POLICY IF EXISTS "Update own change requests" ON public.change_requests;
DROP POLICY IF EXISTS "View approvers for accessible requests" ON public.change_request_approvers;
DROP POLICY IF EXISTS "Manage approvers for own requests" ON public.change_request_approvers;
DROP POLICY IF EXISTS "Approvers can update their approval" ON public.change_request_approvers;

-- Create a security definer function to check if user is requester of a change request
-- This bypasses RLS and prevents recursion
CREATE OR REPLACE FUNCTION public.is_change_request_requester(_change_request_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.change_requests
    WHERE id = _change_request_id
      AND requester_id = _user_id
  )
$$;

-- Create a security definer function to check if user is an approver for a change request
CREATE OR REPLACE FUNCTION public.is_change_request_approver(_change_request_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.change_request_approvers
    WHERE change_request_id = _change_request_id
      AND user_id = _user_id
  )
$$;

-- Recreate change_requests policies WITHOUT referencing change_request_approvers
CREATE POLICY "View change requests" ON public.change_requests
FOR SELECT TO authenticated
USING (
  requester_id = auth.uid()
  OR public.is_admin(auth.uid())
  OR public.has_role(auth.uid(), 'gestor'::app_role)
);

CREATE POLICY "Create own change requests" ON public.change_requests
FOR INSERT TO authenticated
WITH CHECK (requester_id = auth.uid());

CREATE POLICY "Update own change requests" ON public.change_requests
FOR UPDATE TO authenticated
USING (
  requester_id = auth.uid()
  OR public.is_admin(auth.uid())
);

-- Recreate change_request_approvers policies using security definer functions
CREATE POLICY "View approvers" ON public.change_request_approvers
FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.has_role(auth.uid(), 'gestor'::app_role)
  OR public.is_change_request_requester(change_request_id, auth.uid())
  OR user_id = auth.uid()
);

CREATE POLICY "Manage approvers for own requests" ON public.change_request_approvers
FOR INSERT TO authenticated
WITH CHECK (
  public.is_change_request_requester(change_request_id, auth.uid())
  OR public.is_admin(auth.uid())
);

CREATE POLICY "Approvers can update their approval" ON public.change_request_approvers
FOR UPDATE TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_admin(auth.uid())
);