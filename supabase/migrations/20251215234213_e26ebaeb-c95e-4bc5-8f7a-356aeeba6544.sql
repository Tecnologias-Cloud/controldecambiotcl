-- Fix: Prevent email exposure to all authenticated users
-- The current policy "Authenticated users can view approvers basic info" exposes ALL columns including email
-- RLS policies can't restrict columns, only rows - so we need a different approach

-- 1. Drop the overly permissive policy
DROP POLICY IF EXISTS "Authenticated users can view approvers basic info" ON public.profiles;

-- 2. Create a secure function that returns only non-sensitive approver data
-- This function bypasses RLS but only returns safe columns
CREATE OR REPLACE FUNCTION public.get_available_approvers()
RETURNS TABLE (
  id uuid,
  full_name text,
  can_be_approver boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    p.id,
    p.full_name,
    p.can_be_approver
  FROM public.profiles p
  WHERE p.is_active = true 
    AND p.can_be_approver = true;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.get_available_approvers() TO authenticated;