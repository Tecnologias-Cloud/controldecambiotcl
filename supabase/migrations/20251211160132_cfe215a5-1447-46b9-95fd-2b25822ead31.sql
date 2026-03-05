-- Añadir columnas para Fast Track en change_requests
ALTER TABLE public.change_requests 
ADD COLUMN IF NOT EXISTS is_fast_track boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS fast_track_reason text,
ADD COLUMN IF NOT EXISTS fast_track_type text,
ADD COLUMN IF NOT EXISTS fast_track_confirmed boolean DEFAULT false;

-- Comentarios para documentación
COMMENT ON COLUMN public.change_requests.is_fast_track IS 'Indica si la solicitud usa el modo de despliegue rápido';
COMMENT ON COLUMN public.change_requests.fast_track_reason IS 'Motivo obligatorio cuando se usa fast track';
COMMENT ON COLUMN public.change_requests.fast_track_type IS 'Tipo de motivo fast track: urgencia_operativa, ventana_controlada, hotfix_critico';
COMMENT ON COLUMN public.change_requests.fast_track_confirmed IS 'Confirmación de responsabilidad del usuario';