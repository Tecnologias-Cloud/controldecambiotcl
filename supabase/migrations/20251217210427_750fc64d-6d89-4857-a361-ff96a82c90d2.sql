-- Tabla para registrar despliegues de Jenkins
CREATE TABLE public.deployment_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  change_request_id UUID NOT NULL REFERENCES public.change_requests(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  jenkins_job_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DISPARADO',
  triggered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  triggered_by UUID REFERENCES auth.users(id),
  error_message TEXT,
  parameters JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índices para mejorar consultas
CREATE INDEX idx_deployment_runs_change_request ON public.deployment_runs(change_request_id);
CREATE INDEX idx_deployment_runs_project ON public.deployment_runs(project_id);
CREATE INDEX idx_deployment_runs_triggered_at ON public.deployment_runs(triggered_at DESC);

-- Habilitar RLS
ALTER TABLE public.deployment_runs ENABLE ROW LEVEL SECURITY;

-- Políticas RLS: Ver despliegues de sus propias solicitudes o si es admin/gestor
CREATE POLICY "View deployment runs"
ON public.deployment_runs
FOR SELECT
USING (
  is_admin(auth.uid()) OR 
  has_role(auth.uid(), 'gestor'::app_role) OR
  EXISTS (
    SELECT 1 FROM public.change_requests cr 
    WHERE cr.id = deployment_runs.change_request_id 
    AND cr.requester_id = auth.uid()
  )
);

-- Solo admins/gestores o el solicitante pueden insertar
CREATE POLICY "Insert deployment runs"
ON public.deployment_runs
FOR INSERT
WITH CHECK (
  is_admin(auth.uid()) OR 
  has_role(auth.uid(), 'gestor'::app_role) OR
  EXISTS (
    SELECT 1 FROM public.change_requests cr 
    WHERE cr.id = deployment_runs.change_request_id 
    AND cr.requester_id = auth.uid()
  )
);