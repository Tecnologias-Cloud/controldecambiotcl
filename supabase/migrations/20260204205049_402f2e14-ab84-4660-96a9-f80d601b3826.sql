-- Add new fields for Dataproc request type (additive, no existing fields modified)
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS tipo_solicitud TEXT DEFAULT 'CAMBIO' CHECK (tipo_solicitud IN ('CAMBIO', 'DATAPROC')),
ADD COLUMN IF NOT EXISTS dataproc_payload JSONB;

-- Add comment for documentation
COMMENT ON COLUMN public.change_requests.tipo_solicitud IS 'Type of request: CAMBIO (default change request) or DATAPROC (cluster operation)';
COMMENT ON COLUMN public.change_requests.dataproc_payload IS 'JSON payload for Dataproc operations containing cluster info, operation type, and time window';