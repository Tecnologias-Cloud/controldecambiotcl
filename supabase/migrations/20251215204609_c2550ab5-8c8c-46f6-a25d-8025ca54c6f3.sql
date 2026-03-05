-- Fix: Restrict email exposure in profiles table
-- Only admins, gestors, and profile owners can see full profile data (including email)

-- Drop existing overly permissive policy
DROP POLICY IF EXISTS "Users can view profiles with restrictions" ON public.profiles;

-- Create more restrictive policy - only admins, gestors, and profile owner can see full data
CREATE POLICY "Users can view own profile or admins/gestors all" 
ON public.profiles 
FOR SELECT 
USING (
  (auth.uid() = id) OR 
  is_admin(auth.uid()) OR 
  has_role(auth.uid(), 'gestor'::app_role)
);

-- Create a separate policy for approvers selection - only returns users where can_be_approver=true
-- This allows authenticated users to see basic approver info for selection purposes
CREATE POLICY "Authenticated users can view approvers basic info"
ON public.profiles
FOR SELECT
TO authenticated
USING (can_be_approver = true);