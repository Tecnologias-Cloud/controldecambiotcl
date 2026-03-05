-- Habilitar extensión para gen_random_uuid si no existe
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ========================
-- TABLA: qa_versions (catálogo de tags disponibles)
-- ========================
CREATE TABLE IF NOT EXISTS public.qa_versions (
  id BIGSERIAL PRIMARY KEY,
  tag TEXT NOT NULL UNIQUE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source TEXT NOT NULL DEFAULT 'harbor',
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- ========================
-- TABLA: qa_projects (catálogo de proyectos QA)
-- ========================
CREATE TABLE IF NOT EXISTS public.qa_projects (
  id BIGSERIAL PRIMARY KEY,
  project_code TEXT NOT NULL UNIQUE,
  project_name TEXT NOT NULL,
  project_region TEXT NOT NULL,
  jenkins_job TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  approvers JSONB NOT NULL DEFAULT '[]'::jsonb,
  approvals_required INT NOT NULL DEFAULT 1
);

-- ========================
-- TABLA: qa_deploy_requests (solicitudes QA por proyecto)
-- ========================
CREATE TABLE IF NOT EXISTS public.qa_deploy_requests (
  id BIGSERIAL PRIMARY KEY,
  batch_id UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT,

  env TEXT NOT NULL DEFAULT 'qa',
  version_tag TEXT NOT NULL,
  project_code TEXT NOT NULL,
  project_region TEXT NOT NULL,

  notes TEXT,

  approvers JSONB NOT NULL DEFAULT '[]'::jsonb,
  approvals JSONB NOT NULL DEFAULT '[]'::jsonb,
  approvals_required INT NOT NULL DEFAULT 1,

  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  -- status: PENDING_APPROVAL | APPROVED | REJECTED | QUEUED | DEPLOYING | EXEC_OK | EXEC_FAIL

  -- Jenkins tracking
  jenkins_job TEXT,
  jenkins_build INT,
  jenkins_url TEXT,
  jenkins_status TEXT,
  jenkins_message TEXT,

  -- Control de cola / locking
  locked_by TEXT,
  locked_at TIMESTAMPTZ
);

-- ========================
-- ÍNDICES
-- ========================
CREATE INDEX IF NOT EXISTS idx_qa_versions_tag ON public.qa_versions(tag);
CREATE INDEX IF NOT EXISTS idx_qa_requests_status ON public.qa_deploy_requests(status);
CREATE INDEX IF NOT EXISTS idx_qa_requests_batch ON public.qa_deploy_requests(batch_id);
CREATE INDEX IF NOT EXISTS idx_qa_requests_project ON public.qa_deploy_requests(project_code);

-- ========================
-- RLS: qa_versions
-- ========================
ALTER TABLE public.qa_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view qa_versions"
  ON public.qa_versions
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins and gestores can manage qa_versions"
  ON public.qa_versions
  FOR ALL
  USING (public.is_admin(auth.uid()) OR public.has_role(auth.uid(), 'gestor'::app_role));

-- ========================
-- RLS: qa_projects
-- ========================
ALTER TABLE public.qa_projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view active qa_projects"
  ON public.qa_projects
  FOR SELECT
  USING (is_active = true OR public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage qa_projects"
  ON public.qa_projects
  FOR ALL
  USING (public.is_admin(auth.uid()));

-- ========================
-- RLS: qa_deploy_requests
-- ========================
ALTER TABLE public.qa_deploy_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View qa_deploy_requests"
  ON public.qa_deploy_requests
  FOR SELECT
  USING (
    public.is_admin(auth.uid()) 
    OR public.has_role(auth.uid(), 'gestor'::app_role)
    OR public.has_role(auth.uid(), 'aprobador'::app_role)
  );

CREATE POLICY "Create qa_deploy_requests"
  ON public.qa_deploy_requests
  FOR INSERT
  WITH CHECK (
    public.is_admin(auth.uid()) 
    OR public.has_role(auth.uid(), 'gestor'::app_role)
  );

CREATE POLICY "Update qa_deploy_requests"
  ON public.qa_deploy_requests
  FOR UPDATE
  USING (
    public.is_admin(auth.uid()) 
    OR public.has_role(auth.uid(), 'gestor'::app_role)
    OR public.has_role(auth.uid(), 'aprobador'::app_role)
  );

-- ========================
-- DATOS INICIALES: qa_projects
-- ========================
INSERT INTO public.qa_projects (project_code, project_name, project_region, jenkins_job, approvers, approvals_required)
VALUES 
  ('PECUNPAY_QA_ES', 'Pecunpay QA España', 'QA_ES', 'AUT-SANDBOX-APIS-GITLAB-JP', '[]'::jsonb, 1),
  ('ALMENDRALEJO_QA_ES', 'Almendralejo QA España', 'QA_ES', 'AUT-SANDBOX-ALMENDRALEJO-GITLAB-JP', '[]'::jsonb, 1),
  ('CAIXA_GUISSONA_QA_ES', 'Caixa Guissona QA España', 'QA_ES', 'AUT-SANDBOX-CAIXA-GITLAB-JP', '[]'::jsonb, 1),
  ('VANA_QA_CL', 'Vana QA Chile', 'QA_CL', 'AUT-SANDBOX-VANA-GITLAB-JP', '[]'::jsonb, 1),
  ('UTRANSFER_QA_CL', 'UTransfer QA Chile', 'QA_CL', 'AUT-SANDBOX-UTRANSFER-GITLAB-JP', '[]'::jsonb, 1),
  ('AVANZ_QA_CL', 'Avanz QA Chile', 'QA_CL', 'AUT-SANDBOX-AVANZ-GITLAB-JP', '[]'::jsonb, 1)
ON CONFLICT (project_code) DO NOTHING;