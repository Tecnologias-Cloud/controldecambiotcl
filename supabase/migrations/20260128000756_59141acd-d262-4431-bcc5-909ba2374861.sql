-- Create version_evidence table for evidence linked to project+version (not to specific change requests)
CREATE TABLE public.version_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code text NOT NULL,
  version_tag text NOT NULL,
  gate text NOT NULL DEFAULT 'gate_1',
  category text NOT NULL,
  filename text NOT NULL,
  gcs_object_path text,
  link_url text,
  content_type text NOT NULL DEFAULT 'application/octet-stream',
  size_bytes bigint NOT NULL DEFAULT 0,
  checksum text,
  uploaded_by uuid NOT NULL,
  uploaded_by_name text,
  comment text,
  is_not_applicable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  
  -- Constraint: must have either file or link or be marked as N/A
  CONSTRAINT version_evidence_has_content CHECK (
    gcs_object_path IS NOT NULL 
    OR link_url IS NOT NULL 
    OR is_not_applicable = true
  )
);

-- Create index for efficient lookups by project+version
CREATE INDEX idx_version_evidence_project_version ON public.version_evidence(project_code, version_tag);
CREATE INDEX idx_version_evidence_version_tag ON public.version_evidence(version_tag);

-- Enable RLS
ALTER TABLE public.version_evidence ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- SELECT: Admin, gestor, aprobador can view all; others can view their own uploads
CREATE POLICY "View version evidence"
ON public.version_evidence
FOR SELECT
USING (
  public.is_admin(auth.uid()) 
  OR public.has_role(auth.uid(), 'gestor'::app_role)
  OR public.has_role(auth.uid(), 'aprobador'::app_role)
  OR uploaded_by = auth.uid()
);

-- INSERT: Admin and gestor can upload
CREATE POLICY "Upload version evidence"
ON public.version_evidence
FOR INSERT
WITH CHECK (
  public.is_admin(auth.uid()) 
  OR public.has_role(auth.uid(), 'gestor'::app_role)
);

-- UPDATE: Admin and original uploader can update
CREATE POLICY "Update version evidence"
ON public.version_evidence
FOR UPDATE
USING (
  public.is_admin(auth.uid()) 
  OR uploaded_by = auth.uid()
);

-- DELETE: Only admin can delete
CREATE POLICY "Delete version evidence"
ON public.version_evidence
FOR DELETE
USING (public.is_admin(auth.uid()));

-- Add comment
COMMENT ON TABLE public.version_evidence IS 'Evidence files linked to project+version for QA approval, independent of specific change requests';