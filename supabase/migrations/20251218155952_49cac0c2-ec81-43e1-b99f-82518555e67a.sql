-- Add new structured fields for risks and rollback
-- Keep existing columns for legacy data

-- Risks: array of selected predefined options + optional custom text
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS risks_selected JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS risks_other TEXT;

-- Rollback: array of selected strategies + optional custom text + detailed plan
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS rollback_strategies JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS rollback_other TEXT;
ALTER TABLE public.change_requests ADD COLUMN IF NOT EXISTS rollback_details TEXT;

-- Add comments for documentation
COMMENT ON COLUMN public.change_requests.risks_selected IS 'Array of predefined risk options selected (e.g., ["Impacto en disponibilidad de APIs", "Cambio en base de datos (DDL)"])';
COMMENT ON COLUMN public.change_requests.risks_other IS 'Custom risk description when "Otro riesgo" is selected';
COMMENT ON COLUMN public.change_requests.rollback_strategies IS 'Array of predefined rollback strategies selected';
COMMENT ON COLUMN public.change_requests.rollback_other IS 'Custom rollback description when "Otro plan de rollback" is selected';
COMMENT ON COLUMN public.change_requests.rollback_details IS 'Detailed rollback procedure description';
COMMENT ON COLUMN public.change_requests.risks_considerations IS 'Legacy: free-text risks from previous form version';
COMMENT ON COLUMN public.change_requests.rollback_plan IS 'Legacy: free-text rollback plan from previous form version';