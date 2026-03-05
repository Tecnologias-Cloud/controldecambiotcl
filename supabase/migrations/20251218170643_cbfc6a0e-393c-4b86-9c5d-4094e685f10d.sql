-- 1. Create project_environment_namespaces table for the matrix
CREATE TABLE IF NOT EXISTS public.project_environment_namespaces (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  environment TEXT NOT NULL,
  namespace TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, environment, namespace)
);

-- Enable RLS
ALTER TABLE public.project_environment_namespaces ENABLE ROW LEVEL SECURITY;

-- RLS policies for project_environment_namespaces
CREATE POLICY "Everyone can view namespaces" 
ON public.project_environment_namespaces 
FOR SELECT 
USING (true);

CREATE POLICY "Admins can manage namespaces" 
ON public.project_environment_namespaces 
FOR ALL 
USING (public.is_admin(auth.uid()));

-- 2. Add new fields to change_requests
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS namespace_selected TEXT,
ADD COLUMN IF NOT EXISTS endpoints_affected TEXT,
ADD COLUMN IF NOT EXISTS deploy_changes TEXT;

-- 3. Add Jenkins job fields per environment to projects
ALTER TABLE public.projects
ADD COLUMN IF NOT EXISTS jenkins_job_qa_chile TEXT,
ADD COLUMN IF NOT EXISTS jenkins_job_qa_espana TEXT,
ADD COLUMN IF NOT EXISTS jenkins_job_prod_chile TEXT,
ADD COLUMN IF NOT EXISTS jenkins_job_prod_espana TEXT;

-- 4. Insert initial namespace data
-- First we need to get project IDs by code, so we use a DO block

DO $$
DECLARE
  v_caixa_id UUID;
  v_pecunpay_id UUID;
  v_tresds_id UUID;
  v_pecunpay_mig_id UUID;
BEGIN
  -- Get project IDs (may not exist yet)
  SELECT id INTO v_caixa_id FROM public.projects WHERE code = 'CAIXA-GUISSONA' LIMIT 1;
  SELECT id INTO v_pecunpay_id FROM public.projects WHERE code = 'PECUNPAY' LIMIT 1;
  SELECT id INTO v_tresds_id FROM public.projects WHERE code = 'TRESDS' LIMIT 1;
  SELECT id INTO v_pecunpay_mig_id FROM public.projects WHERE code = 'PECUNPAY-MIG' LIMIT 1;
  
  -- Insert namespaces for existing projects
  -- Producción España
  IF v_caixa_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_caixa_id, 'Producción España', 'caixa-apis-nuek')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  IF v_pecunpay_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_pecunpay_id, 'Producción España', 'pcp-apis-postgresql')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  IF v_tresds_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_tresds_id, 'Producción España', 'tresds-apis')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  -- QA España
  IF v_caixa_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_caixa_id, 'QA España', 'caixa-apis-oracle')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  IF v_pecunpay_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_pecunpay_id, 'QA España', 'pcp-apis-postgresql')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  IF v_tresds_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_tresds_id, 'QA España', 'tresds-apis')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
  
  IF v_pecunpay_mig_id IS NOT NULL THEN
    INSERT INTO public.project_environment_namespaces (project_id, environment, namespace)
    VALUES (v_pecunpay_mig_id, 'QA España', 'pcpmig-apis-postgresql')
    ON CONFLICT (project_id, environment, namespace) DO NOTHING;
  END IF;
END $$;