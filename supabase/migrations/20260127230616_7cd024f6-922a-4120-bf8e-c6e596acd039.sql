-- Create evidence_files table for storing evidence metadata
CREATE TABLE public.evidence_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_id text NOT NULL,
  gate text NOT NULL CHECK (gate IN ('gate_1', 'gate_2')),
  category text NOT NULL CHECK (category IN ('Pruebas', 'Documentación', 'Rollback', 'Seguridad', 'Logs', 'Otros')),
  filename text NOT NULL,
  gcs_object_path text NOT NULL,
  content_type text NOT NULL,
  size_bytes bigint NOT NULL,
  checksum text,
  uploaded_by text NOT NULL,
  uploaded_by_name text,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.evidence_files ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Only authenticated users can view/manage evidence
CREATE POLICY "Authenticated users can view evidence"
ON public.evidence_files
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert evidence"
ON public.evidence_files
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can delete evidence"
ON public.evidence_files
FOR DELETE
USING (is_admin(auth.uid()));

-- Create index for faster lookups by change_id
CREATE INDEX idx_evidence_files_change_id ON public.evidence_files(change_id);
CREATE INDEX idx_evidence_files_gate ON public.evidence_files(gate);