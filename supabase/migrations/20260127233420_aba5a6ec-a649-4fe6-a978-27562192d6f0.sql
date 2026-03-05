-- Add support for URL links and "Not Applicable" marking for evidence
ALTER TABLE public.evidence_files 
ADD COLUMN IF NOT EXISTS link_url text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS is_not_applicable boolean NOT NULL DEFAULT false;

-- Add index for faster lookup by category
CREATE INDEX IF NOT EXISTS idx_evidence_files_category ON public.evidence_files(change_id, category);

-- Update RLS policies to support Contributor role (requester of the change request)
-- First drop existing policies
DROP POLICY IF EXISTS "Authenticated users can view evidence" ON public.evidence_files;
DROP POLICY IF EXISTS "Authenticated users can insert evidence" ON public.evidence_files;
DROP POLICY IF EXISTS "Admins can delete evidence" ON public.evidence_files;

-- Create new granular policies

-- View: Admin, Approvers (for the request), and Requester can view
CREATE POLICY "Users can view evidence for accessible requests"
ON public.evidence_files
FOR SELECT
USING (
  public.is_admin(auth.uid()) 
  OR public.has_role(auth.uid(), 'gestor'::app_role)
  OR public.has_role(auth.uid(), 'aprobador'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.change_requests cr 
    WHERE cr.id::text = evidence_files.change_id 
    AND cr.requester_id = auth.uid()
  )
);

-- Insert: Admin, Gestor, and Requester of the request can upload
CREATE POLICY "Users can insert evidence for own requests"
ON public.evidence_files
FOR INSERT
WITH CHECK (
  public.is_admin(auth.uid()) 
  OR public.has_role(auth.uid(), 'gestor'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.change_requests cr 
    WHERE cr.id::text = evidence_files.change_id 
    AND cr.requester_id = auth.uid()
  )
);

-- Delete: Only Admins can delete evidence
CREATE POLICY "Admins can delete evidence"
ON public.evidence_files
FOR DELETE
USING (public.is_admin(auth.uid()));

-- Update: Admins and request owners can update (for marking N/A)
CREATE POLICY "Users can update evidence for own requests"
ON public.evidence_files
FOR UPDATE
USING (
  public.is_admin(auth.uid()) 
  OR EXISTS (
    SELECT 1 FROM public.change_requests cr 
    WHERE cr.id::text = evidence_files.change_id 
    AND cr.requester_id = auth.uid()
  )
);