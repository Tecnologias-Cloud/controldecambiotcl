-- Enable RLS on release_catalog table
ALTER TABLE public.release_catalog ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to view release catalog
CREATE POLICY "Authenticated users can view release catalog"
ON public.release_catalog
FOR SELECT
USING (auth.uid() IS NOT NULL);